const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const ACTIVE_WINDOW_MS = 2 * 60 * 1000
const DONE_WINDOW_MS = 45 * 1000
const RECENT_WINDOW_MS = 24 * 60 * 60 * 1000
const MAX_SESSIONS = 5
const MAX_INDEX_ENTRIES = 24
const MAX_FILE_CANDIDATES = 12
const TAIL_BYTES = 256 * 1024

const rolloutPathCache = new Map()

function createDefaultCodexState(now = Date.now()) {
  return {
    enabled: true,
    status: 'idle',
    updatedAt: now,
    activeSessionId: null,
    freshCount: 0,
    activeCount: 0,
    sessions: [],
    error: null,
  }
}

function getCodexHome() {
  return process.env.CODEX_HOME || path.join(os.homedir(), '.codex')
}

function parseJsonLines(raw) {
  const items = []

  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue
    try {
      items.push(JSON.parse(line))
    } catch {
      // Codex may be writing the final line while we read it.
    }
  }

  return items
}

function cleanText(value, fallback = '') {
  return String(value ?? fallback)
    .replace(/\s+/g, ' ')
    .trim()
}

function truncateText(value, maxLength) {
  const text = cleanText(value)
  if (text.length <= maxLength) return text
  return `${text.slice(0, maxLength - 1).trim()}...`
}

function formatDateParts(timestamp, useUtc) {
  const date = new Date(timestamp)
  const year = useUtc ? date.getUTCFullYear() : date.getFullYear()
  const month = useUtc ? date.getUTCMonth() + 1 : date.getMonth() + 1
  const day = useUtc ? date.getUTCDate() : date.getDate()

  return [
    String(year),
    String(month).padStart(2, '0'),
    String(day).padStart(2, '0'),
  ]
}

function getCandidateDateFolders(sessionsRoot, timestamp) {
  const folders = new Set()

  for (const offsetDays of [-1, 0, 1]) {
    const nextTimestamp = timestamp + offsetDays * 24 * 60 * 60 * 1000
    for (const useUtc of [false, true]) {
      folders.add(path.join(sessionsRoot, ...formatDateParts(nextTimestamp, useUtc)))
    }
  }

  return [...folders]
}

function findRolloutFileForSession(codexHome, sessionId, updatedAt) {
  const cachedPath = rolloutPathCache.get(sessionId)
  if (cachedPath && fs.existsSync(cachedPath)) return cachedPath

  const sessionsRoot = path.join(codexHome, 'sessions')
  for (const folder of getCandidateDateFolders(sessionsRoot, updatedAt)) {
    let entries
    try {
      entries = fs.readdirSync(folder, { withFileTypes: true })
    } catch {
      continue
    }

    const match = entries.find(
      (entry) =>
        entry.isFile() &&
        entry.name.endsWith('.jsonl') &&
        entry.name.includes(sessionId),
    )

    if (match) {
      const filePath = path.join(folder, match.name)
      rolloutPathCache.set(sessionId, filePath)
      return filePath
    }
  }

  return null
}

function getSessionIdFromRolloutName(name) {
  const match = name.match(
    /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jsonl$/i,
  )
  return match?.[1] ?? null
}

function readRecentRolloutFiles(codexHome, now) {
  const sessionsRoot = path.join(codexHome, 'sessions')
  const files = []

  for (const folder of getCandidateDateFolders(sessionsRoot, now)) {
    let entries
    try {
      entries = fs.readdirSync(folder, { withFileTypes: true })
    } catch {
      continue
    }

    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.endsWith('.jsonl')) continue
      const id = getSessionIdFromRolloutName(entry.name)
      if (!id) continue

      const filePath = path.join(folder, entry.name)
      let stats
      try {
        stats = fs.statSync(filePath)
      } catch {
        continue
      }

      if (now - stats.mtimeMs > RECENT_WINDOW_MS) continue

      files.push({
        id,
        filePath,
        updatedAt: stats.mtimeMs,
      })
    }
  }

  return files
    .sort((left, right) => right.updatedAt - left.updatedAt)
    .slice(0, MAX_FILE_CANDIDATES)
}

function readFileTail(filePath) {
  const stats = fs.statSync(filePath)
  const start = Math.max(0, stats.size - TAIL_BYTES)
  const length = stats.size - start
  const buffer = Buffer.alloc(length)
  const fd = fs.openSync(filePath, 'r')

  try {
    fs.readSync(fd, buffer, 0, length, start)
  } finally {
    fs.closeSync(fd)
  }

  return buffer.toString('utf8')
}

function commandLabel(command) {
  if (Array.isArray(command)) return truncateText(command.at(-1) || command[0], 72)
  return truncateText(command, 72)
}

function summarizeEvent(item) {
  const payload = item?.payload ?? {}
  const timestamp = Number.isNaN(Date.parse(item?.timestamp)) ? Date.now() : Date.parse(item.timestamp)

  if (item?.type === 'event_msg') {
    if (payload.type === 'user_message') {
      return { status: 'active', label: 'новый запрос', timestamp }
    }

    if (payload.type === 'agent_message') {
      const message = truncateText(payload.message, 96)
      return {
        status: 'done',
        label: message ? `агент ответил: ${message}` : 'агент ответил',
        timestamp,
      }
    }

    if (payload.type === 'exec_command_begin') {
      return {
        status: 'command',
        label: `команда запущена: ${commandLabel(payload.command)}`,
        timestamp,
      }
    }

    if (payload.type === 'exec_command_end') {
      return {
        status: 'done',
        label: `команда завершилась: ${commandLabel(payload.command)}`,
        timestamp,
      }
    }

    // token_count often lands after a real answer, so it is too noisy for status.
  }

  if (item?.type === 'response_item') {
    if (payload.type === 'function_call') {
      return { status: 'command', label: `инструмент: ${cleanText(payload.name, 'command')}`, timestamp }
    }

    if (payload.type === 'message' && payload.role === 'assistant') {
      return { status: 'done', label: 'агент ответил', timestamp }
    }
  }

  return null
}

function getLastEvent(filePath) {
  if (!filePath) return null

  let items
  try {
    items = parseJsonLines(readFileTail(filePath))
  } catch {
    return null
  }

  for (let index = items.length - 1; index >= 0; index -= 1) {
    const event = summarizeEvent(items[index])
    if (event) return event
  }

  return null
}

function settleStatus(status, ageMs) {
  if (status === 'done' && ageMs <= DONE_WINDOW_MS) return 'done'
  if (ageMs <= ACTIVE_WINDOW_MS) return status
  return 'idle'
}

function readSessionIndex(codexHome, now) {
  const indexPath = path.join(codexHome, 'session_index.jsonl')
  const raw = fs.readFileSync(indexPath, 'utf8')

  return parseJsonLines(raw)
    .map((entry) => {
      const updatedAt = Date.parse(entry.updated_at)
      return {
        id: cleanText(entry.id),
        title: truncateText(entry.thread_name || 'Codex chat', 80),
        updatedAt,
      }
    })
    .filter((entry) => entry.id && Number.isFinite(entry.updatedAt))
    .filter((entry) => now - entry.updatedAt <= RECENT_WINDOW_MS)
    .sort((left, right) => right.updatedAt - left.updatedAt)
}

function isActiveWorkStatus(status) {
  return status === 'active' || status === 'thinking' || status === 'command'
}

function mergeSessionCandidates(codexHome, now) {
  const indexEntries = readSessionIndex(codexHome, now)
  const recentFiles = readRecentRolloutFiles(codexHome, now)
  const indexById = new Map(indexEntries.map((entry) => [entry.id, entry]))
  const candidates = new Map()

  for (const entry of indexEntries.slice(0, MAX_INDEX_ENTRIES)) {
    candidates.set(entry.id, {
      ...entry,
      filePath: findRolloutFileForSession(codexHome, entry.id, entry.updatedAt),
    })
  }

  for (const file of recentFiles) {
    const indexed = indexById.get(file.id)
    const existing = candidates.get(file.id)

    candidates.set(file.id, {
      id: file.id,
      title: indexed?.title ?? existing?.title ?? 'Codex chat',
      updatedAt: Math.max(file.updatedAt, indexed?.updatedAt ?? 0, existing?.updatedAt ?? 0),
      filePath: file.filePath,
    })
  }

  return {
    freshCount: indexEntries.length,
    candidates: [...candidates.values()]
      .filter((entry) => now - entry.updatedAt <= RECENT_WINDOW_MS)
      .sort((left, right) => right.updatedAt - left.updatedAt),
  }
}

function readCodexState({ enabled }) {
  const now = Date.now()
  const state = createDefaultCodexState(0)
  state.enabled = Boolean(enabled)

  if (!state.enabled) {
    return state
  }

  const codexHome = getCodexHome()

  try {
    const { candidates, freshCount } = mergeSessionCandidates(codexHome, now)
    const sessions = candidates.slice(0, MAX_SESSIONS).map((entry) => {
      const filePath = entry.filePath ?? findRolloutFileForSession(codexHome, entry.id, entry.updatedAt)
      const lastEvent = getLastEvent(filePath)
      const eventTimestamp = lastEvent?.timestamp ?? entry.updatedAt
      const status = settleStatus(lastEvent?.status ?? 'active', now - eventTimestamp)

      return {
        id: entry.id,
        title: entry.title,
        updatedAt: entry.updatedAt,
        status,
        lastEvent: lastEvent?.label ?? 'чат обновлен',
        eventAt: eventTimestamp,
      }
    })

    const activeCount = sessions.filter((session) => isActiveWorkStatus(session.status)).length
    const activeSession =
      sessions.find((session) => isActiveWorkStatus(session.status)) ??
      sessions.find((session) => session.status === 'done') ??
      null

    state.sessions = sessions
    state.freshCount = freshCount
    state.activeCount = activeCount
    state.activeSessionId = activeSession?.id ?? null
    state.status = activeSession?.status ?? 'idle'
    state.updatedAt = activeSession?.updatedAt ?? 0
    return state
  } catch (error) {
    return {
      ...state,
      status: 'error',
      error: error instanceof Error ? error.message : 'Codex sessions unavailable',
    }
  }
}

module.exports = {
  createDefaultCodexState,
  readCodexState,
}
