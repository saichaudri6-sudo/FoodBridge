import { useLayoutEffect, useRef } from 'react'
import { motion, useMotionValue, useTransform, type MotionValue } from 'framer-motion'
import { ArrowRight, ArrowUp, ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { SectionLabel } from '../components/ui'
import { KineticHero } from './KineticHero'

type Progress = MotionValue<number>
const clamp = (n: number) => Math.min(1, Math.max(0, n))

// Each spread enters from 0 to 1 and reconfigures from 1 to 2 as its successor arrives.
// Measure on resize only. The final spreads settle at the actual scroll limit.
function useSpread(scroll: Progress, last = false) {
  const ref = useRef<HTMLElement>(null)
  const bounds = useMotionValue([0, 1, 2, 3])
  useLayoutEffect(() => {
    const node = ref.current!
    const measure = () => {
      const height = document.documentElement.clientHeight
      const limit = document.documentElement.scrollHeight - height
      const top = node.getBoundingClientRect().top + window.scrollY
      const start = top - height
      const settle = Math.min(limit - 1, start + Math.min(height * .61, node.offsetHeight * .85))
      // Match the workflow's exit to the sticky masthead at every height.
      const inset = node.id === 'system' ? parseFloat(getComputedStyle(node).scrollMarginTop) : height * .08
      const exit = Math.max(settle, top - inset, start + node.offsetHeight - height * .12)
      const end = top + node.offsetHeight - (node.id === 'system' ? inset : 0)
      bounds.set([start, settle, exit, end])
    }
    const observer = new ResizeObserver(measure)
    observer.observe(document.body)
    observer.observe(node)
    window.addEventListener('resize', measure)
    measure()
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [bounds])
  const progress = useTransform(() => {
    const [start, settle, exit, end] = bounds.get()
    const position = scroll.get()
    return clamp((position - start) / Math.max(1, settle - start)) +
      (last ? 0 : clamp((position - exit) / Math.max(1, end - exit)))
  })
  return { ref, progress }
}

function Title({ p, label, first, second, slide = false }: {
  p: Progress
  label: string
  first: string
  second: string
  slide?: boolean
}) {
  const stops = [0, 1, 2]
  const x = useTransform(p, stops, slide ? ['39%', '0%', '26%'] : ['22%', '0%', '14%'])
  const offset = useTransform(p, stops, ['14%', '0%', '9%'])
  const counter = useTransform(p, stops, [.8, 1, .87])
  const scale = useTransform(p, stops, [.66, 1, .78])
  const rule = useTransform(p, stops, [.15, 1, .4])
  const number = useTransform(p, stops, ['-2vw', '0vw', '0vw'])
  const mask = useTransform(p, [0, .75], ['inset(-8% 90% -8% -2%)', 'inset(-8% -2% -8% -2%)'])
  return (
    <>
      <div className="index-line">
        <motion.div style={{ x: number }}><SectionLabel>{label}</SectionLabel></motion.div>
        <motion.i aria-hidden style={{ scaleX: rule }} />
      </div>
      <h2 className="display">
        <motion.span style={{ x, scale }}>{first} </motion.span>
        <motion.span style={{ x: slide ? offset : 0, scale: counter, clipPath: mask }}>{second}</motion.span>
      </h2>
    </>
  )
}

const steps = [
  ['List', 'A restaurant posts the food, quantity, allergens and pickup window.'],
  ['Match', 'NGOs find nearby offers ranked by distance, capacity, pickup time and expiry.'],
  ['Claim', 'One NGO reserves the donation. Both teams can follow its status.'],
  ['Collect', 'The NGO picks up the food and the handover is confirmed.'],
]

function Step({ p, index }: { p: Progress, index: number }) {
  const [title, copy] = steps[index]
  const stops = [.15 + index * .08, 1, 2]
  const scaleY = useTransform(p, stops, [0, 1, .25])
  const rotate = useTransform(p, stops, [-90, 0, 90])
  const y = useTransform(p, stops, [12, 0, -8])
  return (
    <div>
      <motion.i aria-hidden style={{ scaleY }} />
      <div className="meta flex justify-between">0{index + 1}
        {index < 3 && <motion.span style={{ rotate }}><ArrowRight aria-hidden /></motion.span>}
      </div>
      <motion.div style={{ y }}><h3>{title}</h3><p>{copy}</p></motion.div>
    </div>
  )
}

function NetworkPanel({ p, ngo }: { p: Progress, ngo: boolean }) {
  const x = useTransform(p, [0, 1, 2], [ngo ? '-10%' : '10%', '0%', ngo ? '4%' : '-4%'])
  const rotate = useTransform(p, [0, 1, 2], [ngo ? -90 : 90, 0, 45])
  return (
    <Link className="role-link" to={ngo ? '/register?role=ngo' : '/register?role=restaurant'}>
      <motion.div style={{ x }}>
        <span className="meta">{ngo ? 'Find food' : 'Offer food'}</span>
        <strong>{ngo ? 'Join as an NGO' : 'Join as a restaurant'}</strong>
      </motion.div>
      <motion.span style={{ rotate }}><ArrowUpRight aria-hidden /></motion.span>
    </Link>
  )
}

export function EditorialSequence({ scroll }: { scroll: Progress }) {
  const { ref: systemRef, progress: system } = useSpread(scroll)
  const { ref: networkRef, progress: network } = useSpread(scroll)
  const { ref: impactRef, progress: impact } = useSpread(scroll)
  const { ref: joinRef, progress: join } = useSpread(scroll, true)
  const { ref: footerRef, progress: footer } = useSpread(scroll, true)
  const rule = useTransform(system, [0, 1, 2], [.1, 1, .45])
  const split = useTransform(network, [0, 1, 2], [0, 1, .3])
  const tint = useTransform(network, [0, 1, 2], [0, 1, 0])
  const tilt = useTransform(impact, [0, 1, 2], [-90, 0, 135])
  const shift = useTransform(impact, [0, 1, 2], ['-6%', '0%', '-3%'])
  const handoff = useTransform(join, [0, 1], [1, .72])
  const expansion = useTransform(join, [0, 1], [.2, 1])
  const spin = useTransform(join, [0, 1], [135, 0])
  const finish = useTransform(footer, [0, 1], [0, 1])
  const lock = useTransform(footer, [0, 1], ['12vw', '0vw'])
  const arrow = useTransform(footer, [0, 1], [180, 0])

  return (
    <>
      <main>
        <KineticHero workflow={system} />
        <section className="spread" id="system" ref={systemRef}>
          <Title slide p={system} label="02 / The system" first="How it" second="works" />
          <motion.div className="axis" style={{ scaleX: rule }} />
          <div className="process">
            {steps.map(([title], i) => <Step key={title} index={i} p={system} />)}
          </div>
        </section>
        <motion.section className="spread" id="network" ref={networkRef}>
          <motion.div className="wash" aria-hidden style={{ opacity: tint }} />
          <Title slide p={network} label="03 / The network" first="Two sides." second="One network." />
          <div className="panels">
            <NetworkPanel p={network} ngo={false} />
            <motion.i aria-hidden style={{ scaleY: split }} />
            <NetworkPanel p={network} ngo />
          </div>
        </motion.section>
        <section className="spread" id="impact" ref={impactRef}>
          <Title slide p={impact} label="04 / The impact" first="Count what" second="gets collected." />
          <div className="ledger">
            <motion.svg aria-hidden viewBox="0 0 100 100" style={{ rotate: tilt, scale: handoff }}>
              <circle cx="50" cy="50" r="47" />
              <path d="M3 50H97M50 3V97" />
              <circle cx="50" cy="24" r="8" fill="var(--highlight)" stroke="none" />
            </motion.svg>
            <motion.p className="impact" style={{ x: shift }}>Only confirmed pickups count toward impact. Each donation counts once, with servings, kilograms and packets tracked separately.</motion.p>
          </div>
        </section>
        <section className="spread" id="join" ref={joinRef}>
          <motion.div aria-hidden className="ink-panel" style={{ scaleX: expansion }} />
          <Title p={join} label="05 / Get involved" first="Join the" second="network." />
          <Link className="action" to="/register">Get started
            <motion.span style={{ rotate: spin }}><ArrowUpRight aria-hidden /></motion.span>
          </Link>
        </section>
      </main>
      <footer className="meta" ref={footerRef}>
        <motion.div className="axis" style={{ scaleX: finish }} />
        <motion.span style={{ x: lock }}>Food/Bridge &copy; 2026</motion.span>
        <a href="#top">Back to top <motion.span style={{ rotate: arrow }}><ArrowUp aria-hidden /></motion.span></a>
      </footer>
    </>
  )
}
