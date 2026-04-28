import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CAT_FRAMES, CAT_RENDERED_WIDTH } from '../catFrames'
import { CritterSprite } from '../components/CritterSprite'
import type { CatExpression, CatMode, SpeechTone } from '../types'
import { clampStat, pickRandom } from '../utils'

const SLEEP_LINES = ['zzz...', 'dreaming', 'tiny nap']
const WORK_LINES = ['typing...', 'serious hat', 'ship it?', 'debugging']
const LOUNGE_LINES = ['important', 'hmm', 'meeting', 'boss mode']

export function WebApp() {
  const stageRef = useRef<HTMLDivElement>(null)
  const [x, setX] = useState(32)
  const [direction, setDirection] = useState<1 | -1>(1)
  const [frame, setFrame] = useState(0)
  const [mode, setMode] = useState<CatMode>('roam')
  const [boost, setBoost] = useState(false)
  const [pets, setPets] = useState(0)
  const [treats, setTreats] = useState(0)
  const [expression, setExpression] = useState<CatExpression>('neutral')
  const [heartBurst, setHeartBurst] = useState(0)
  const [materializing, setMaterializing] = useState(false)
  const [happiness, setHappiness] = useState(72)
  const [energy, setEnergy] = useState(64)
  const [fullness, setFullness] = useState(58)
  const expressionTimerRef = useRef<number | undefined>(undefined)
  const materializeTimerRef = useRef<number | undefined>(undefined)
  const [speech, setSpeech] = useState({
    id: 0,
    text: 'hello',
    tone: 'idle' as SpeechTone,
  })

  const say = useCallback((text: string, tone: SpeechTone = 'idle') => {
    setSpeech((currentSpeech) => ({
      id: currentSpeech.id + 1,
      text,
      tone,
    }))
  }, [])

  useEffect(() => {
    return () => {
      if (expressionTimerRef.current) window.clearTimeout(expressionTimerRef.current)
      if (materializeTimerRef.current) window.clearTimeout(materializeTimerRef.current)
    }
  }, [])

  const mood = useMemo(() => {
    if (mode === 'sleep') return 'sleeping'
    if (mode === 'work') return 'working'
    if (mode === 'lounge') return 'official'
    if (mode === 'play') return 'playing'
    if (boost) return 'zooming'
    if (fullness < 25) return 'snackish'
    if (energy < 22) return 'sleepy'
    if (happiness > 84) return 'purring'
    return 'patrolling'
  }, [boost, energy, fullness, happiness, mode])

  useEffect(() => {
    if (mode !== 'roam' && mode !== 'play') return

    let animationFrame = 0
    let lastTime = performance.now()

    const tick = (time: number) => {
      const delta = Math.min(time - lastTime, 32)
      lastTime = time
      const speed = mode === 'play' ? 0.24 : boost ? 0.26 : 0.13

      setX((currentX) => {
        const stageWidth = stageRef.current?.clientWidth ?? 760
        const maxX = Math.max(stageWidth - CAT_RENDERED_WIDTH - 22, 22)
        const nextX = currentX + direction * speed * delta

        if (nextX >= maxX) {
          setDirection(-1)
          return maxX
        }

        if (nextX <= 22) {
          setDirection(1)
          return 22
        }

        return nextX
      })

      animationFrame = requestAnimationFrame(tick)
    }

    animationFrame = requestAnimationFrame(tick)

    return () => cancelAnimationFrame(animationFrame)
  }, [boost, direction, mode])

  useEffect(() => {
    if (mode !== 'roam' && mode !== 'play') return
    const interval = window.setInterval(() => {
      setFrame((currentFrame) => (currentFrame + 1) % CAT_FRAMES.length)
    }, mode === 'play' ? 95 : boost ? 110 : 150)

    return () => window.clearInterval(interval)
  }, [boost, mode])

  useEffect(() => {
    if (mode !== 'roam' && mode !== 'play') return
    const interval = window.setInterval(() => {
      setDirection(Math.random() > 0.5 ? 1 : -1)
    }, mode === 'play' ? 1300 : 2400)

    return () => window.clearInterval(interval)
  }, [mode])

  useEffect(() => {
    const interval = window.setInterval(() => {
      setEnergy((currentEnergy) =>
        clampStat(
          currentEnergy +
            (mode === 'sleep'
              ? 8
              : mode === 'work'
                ? -5
                : mode === 'play'
                  ? -4
                  : -2),
        ),
      )
      setFullness((currentFullness) =>
        clampStat(currentFullness - (mode === 'sleep' ? 1 : mode === 'play' ? 4 : 3)),
      )
      setHappiness((currentHappiness) =>
        clampStat(
          currentHappiness +
            (mode === 'work'
              ? -3
              : mode === 'sleep'
                ? 1
                : mode === 'play'
                  ? 2
                  : fullness > 20
                    ? -1
                    : -4),
        ),
      )
    }, 2800)

    return () => window.clearInterval(interval)
  }, [fullness, mode])

  useEffect(() => {
    if (!boost) return
    const timeout = window.setTimeout(() => setBoost(false), 2600)

    return () => window.clearTimeout(timeout)
  }, [boost])

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (mode === 'sleep') {
        say(pickRandom(SLEEP_LINES), 'idle')
        return
      }

      if (mode === 'work') {
        say(pickRandom(WORK_LINES), 'event')
        setHappiness((currentHappiness) => clampStat(currentHappiness + 1))
        return
      }

      if (mode === 'lounge') {
        say(pickRandom(LOUNGE_LINES), 'event')
        setHappiness((currentHappiness) => clampStat(currentHappiness + 1))
        return
      }

      const event = Math.floor(Math.random() * 5)

      if (event === 0) {
        say('found dust', 'event')
        setHappiness((currentHappiness) => clampStat(currentHappiness + 2))
        return
      }

      if (event === 1) {
        say('tiny zoomies', 'happy')
        setBoost(true)
        setEnergy((currentEnergy) => clampStat(currentEnergy - 4))
        setHappiness((currentHappiness) => clampStat(currentHappiness + 5))
        return
      }

      if (event === 2) {
        say('snack?', 'event')
        setFullness((currentFullness) => clampStat(currentFullness - 3))
        return
      }

      if (event === 3) {
        say('void stare', 'idle')
        setHappiness((currentHappiness) => clampStat(currentHappiness + 1))
        return
      }

      say('tail chase', 'happy')
      setMode('play')
      setEnergy((currentEnergy) => clampStat(currentEnergy - 5))
    }, 8500)

    return () => window.clearInterval(interval)
  }, [mode, say])

  const petCat = () => {
    setPets((currentPets) => currentPets + 1)
    setHappiness((currentHappiness) => clampStat(currentHappiness + 12))
    say('prr', 'happy')
    setBoost(true)
    setMode('roam')
  }

  const cheerCat = () => {
    if (mode === 'sleep') return
    setExpression('happy')
    setHeartBurst((currentBurst) => currentBurst + 1)
    setHappiness((currentHappiness) => clampStat(currentHappiness + 5))
    say(mode === 'work' ? 'prr-ductive' : 'yay!', 'happy')

    if (expressionTimerRef.current) window.clearTimeout(expressionTimerRef.current)
    expressionTimerRef.current = window.setTimeout(() => {
      setExpression('neutral')
    }, 1800)
  }

  const giveTreat = () => {
    setTreats((currentTreats) => currentTreats + 1)
    setFullness((currentFullness) => clampStat(currentFullness + 18))
    setHappiness((currentHappiness) => clampStat(currentHappiness + 8))
    setEnergy((currentEnergy) => clampStat(currentEnergy + 4))
    say('cronch', 'happy')
    setBoost(true)
    setMode('roam')
  }

  const setRoamMode = () => {
    setMode('roam')
    say('wander', 'idle')
  }

  const setSleepMode = () => {
    setMode('sleep')
    setBoost(false)
    setFrame(0)
    say('goodnight', 'idle')
  }

  const setPlayMode = () => {
    setMode('play')
    setBoost(false)
    setHappiness((currentHappiness) => clampStat(currentHappiness + 6))
    setEnergy((currentEnergy) => clampStat(currentEnergy - 6))
    say('mouse!', 'happy')
  }

  const setWorkMode = () => {
    setMode('work')
    setBoost(false)
    setDirection(1)
    setFrame(0)
    say('focus', 'event')
  }

  const setLoungeMode = () => {
    const stageWidth = stageRef.current?.clientWidth ?? 760
    const maxX = Math.max(stageWidth - CAT_RENDERED_WIDTH - 22, 22)

    setX(Math.max(22, maxX / 2))
    setMode('lounge')
    setBoost(false)
    setDirection(1)
    setFrame(0)
    setExpression('neutral')
    say('poof', 'event')
    setMaterializing(true)

    if (materializeTimerRef.current) window.clearTimeout(materializeTimerRef.current)
    materializeTimerRef.current = window.setTimeout(() => {
      setMaterializing(false)
      say('important', 'event')
    }, 1100)
  }

  return (
    <main className="app-shell">
      <section className="intro" aria-labelledby="title">
        <p className="eyebrow">Tiny Idle Critter prototype</p>
        <h1 id="title">Pixel cat runner</h1>
        <p className="lede">
          A tiny gray pixel friend for the future desktop companion app.
        </p>
      </section>

      <section className="stage-wrap" aria-label="Pixel cat playground">
        <div className="status-bar">
          <span>Mood: {mood}</span>
          <span>Pets: {pets}</span>
          <span>Treats: {treats}</span>
          <span>Mode: {mode}</span>
        </div>

        <div className="stage" ref={stageRef}>
          <div className="window-spark window-spark-one" />
          <div className="window-spark window-spark-two" />
          <CritterSprite
            className={`cat-runner cat-mode-${mode} cat-dir-${
              direction === 1 ? 'right' : 'left'
            } ${materializing ? 'cat-materializing' : ''}`}
            direction={direction}
            expression={expression}
            frame={frame}
            heartBurst={heartBurst}
            materializing={materializing}
            mode={mode}
            onClick={cheerCat}
            speechKey={speech.id}
            speechText={speech.text}
            speechTone={speech.tone}
            style={{ transform: `translate3d(${x}px, 0, 0)` }}
          />
          <div className="floor-line" />
        </div>

        <div className="meters" aria-label="Critter meters">
          <div className="meter">
            <span>Happy</span>
            <div className="meter-track">
              <div style={{ width: `${happiness}%` }} />
            </div>
          </div>
          <div className="meter">
            <span>Energy</span>
            <div className="meter-track">
              <div style={{ width: `${energy}%` }} />
            </div>
          </div>
          <div className="meter">
            <span>Full</span>
            <div className="meter-track">
              <div style={{ width: `${fullness}%` }} />
            </div>
          </div>
        </div>

        <div className="controls" aria-label="Critter controls">
          <button type="button" onClick={setRoamMode}>
            Roam
          </button>
          <button type="button" onClick={petCat}>
            Pet
          </button>
          <button type="button" onClick={giveTreat}>
            Treat
          </button>
          <button type="button" onClick={setPlayMode}>
            Play
          </button>
          <button type="button" onClick={setSleepMode}>
            Sleep
          </button>
          <button type="button" onClick={setWorkMode}>
            Work
          </button>
          <button type="button" onClick={setLoungeMode}>
            Lounge
          </button>
        </div>
      </section>
    </main>
  )
}
