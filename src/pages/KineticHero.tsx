import { useRef, useSyncExternalStore } from 'react'
import { motion, useScroll, useTransform, type MotionValue } from 'framer-motion'
import { ArrowDown, ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { SectionLabel } from '../components/ui'

const compact = matchMedia('(max-width: 767px)')
const staticPoster = matchMedia('(prefers-reduced-motion: reduce), (max-height: 640px)')
function subscribe(update: () => void) {
  const queries = [compact, staticPoster]
  queries.forEach(query => query.addEventListener('change', update))
  return () => queries.forEach(query => query.removeEventListener('change', update))
}

function Word({ children, row, progress, mobile }: {
  children: string
  row: number
  progress: MotionValue<number>
  mobile: boolean
}) {
  const stops = [0, .35, .78, 1]
  const x = useTransform(progress, stops, mobile
    ? ['0vw', '14vw', '38vw', '38vw']
    : ['0vw', `${28 + row * 3}vw`, '60vw', '60vw'])
  const scale = useTransform(progress, stops, mobile ? [1, .69, .48, .48] : [1, .62, .37, .37])
  // Keep the baselines one scaled line apart as the stack contracts.
  const y = useTransform(scale, value => `${(value - 1) * row * .88}em`)
  return <motion.span className={row === 1 ? 'outline-word' : ''} style={{ x, y, scale }}><span>{children}</span> </motion.span>
}

export function KineticHero({ workflow }: { workflow: MotionValue<number> }) {
  const track = useRef<HTMLElement>(null)
  const mobile = useSyncExternalStore(subscribe, () => compact.matches)
  const still = useSyncExternalStore(subscribe, () => staticPoster.matches)
  const { scrollYProgress } = useScroll({ target: track, offset: ['start start', 'end end'] })
  const progress = useTransform(scrollYProgress, value => still ? 0 : value)
  const graphic = useTransform(progress, [0, .22], [1, 0])
  const lineX = useTransform(progress, [0, .75], ['0vw', mobile ? '-36vw' : '-10vw'])
  const guideScale = useTransform(progress, [0, .48], [1, mobile ? .4 : 1])
  const lineY = useTransform(progress, [0, .66], ['0%', '-100%'])
  const reveal = useTransform(progress, mobile ? [.37, .76] : [.28, .72], [0, 1])
  const growth = useTransform(() => (.58 + .42 * reveal.get()) * (1 - .24 * Math.min(1, workflow.get())))
  const retreat = useTransform(workflow, [0, 1], ['0vw', mobile ? '0vw' : '11vw'])
  const direction = useTransform(workflow, [0, 1], [0, -90])
  const rotation = useTransform(progress, [0, .22], [0, 75])
  const lift = useTransform(progress, [0, .78], ['0%', mobile ? '-37%' : '-44%'])
  return (
    <section className="track" ref={track}>
      <div id={still ? undefined : "mission"} className="mission-anchor" />
      <div className="poster">
        <div className="coordinates meta">
          <span>Redistribution / 01</span><span>India &mdash; 2026</span>
        </div>
        <div className="stage">
          <motion.div aria-hidden className="horizontal" style={{ y: lineY }} />
          <motion.div aria-hidden className="registration" style={{ opacity: graphic }}>
            <motion.svg style={{ rotate: still ? 0 : rotation }} viewBox="0 0 200 200" fill="none" stroke="currentColor">
              <circle cx="100" cy="100" r="81" />
              <path d="M100 19V181 M19 100H181" />
            </motion.svg>
          </motion.div>
          <motion.div aria-hidden className="guide" style={{ x: lineX, scaleY: guideScale }} />
          <motion.div className="headline-frame" style={{ y: lift }}>
            <h1 className="display" aria-label="Good food. Re/routed.">
              {['Good', 'Food.', 'Re/routed.'].map((word, row) =>
                <Word key={word} row={row} progress={progress} mobile={mobile}>{word}</Word>
              )}
            </h1>
          </motion.div>
          <motion.div className="problem" id={still ? "mission" : "problem"} style={{ opacity: still ? 1 : reveal, scale: still ? 1 : growth, x: still ? 0 : retreat }}>
            <SectionLabel>01 / The problem</SectionLabel>
            <h2 className="display">Surplus is<br />not waste.</h2>
            <p>A kitchen has food left after service. A nearby NGO needs meals. Without a timely pickup, that food goes to waste.</p>
          </motion.div>
        </div>
        <div className="rail">
          <p>Surplus is not waste. It is a resource in the wrong place.</p>
          <Link className="action primary" to="/register">Join the network <ArrowUpRight aria-hidden /></Link>
          <a className="action" href="#system">How it works <motion.span style={{ rotate: still ? 0 : direction }}><ArrowDown aria-hidden /></motion.span></a>
        </div>
      </div>
    </section>
  )
}
