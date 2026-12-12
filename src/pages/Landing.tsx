import { motion, useScroll, type MotionValue } from 'framer-motion'
import { EditorialSequence } from './EditorialSequence'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Menu, X } from 'lucide-react'
import { Button } from '../components/ui'
import '../styles/landing.css'

function Navigation({ scrollYProgress }: { scrollYProgress: MotionValue<number> }) {
  const [open, setOpen] = useState(false)
  const menu = useRef<HTMLButtonElement>(null)
  return (
    <header className="mast" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
    }} onKeyDown={event => {
      if (event.key === 'Escape' && open) {
        setOpen(false)
        menu.current?.focus()
      }
    }}>
      <a className="brand" href="#top">Food/Bridge</a>
      <Button ref={menu} className="menu" variant="secondary" aria-expanded={open}
        aria-controls="navigation" onClick={() => setOpen(!open)}>
        {open ? <X aria-hidden /> : <Menu aria-hidden />} Menu
      </Button>
      <nav id="navigation" aria-label="Main" data-open={open} onClick={() => setOpen(false)}>
        <a href="#mission">Mission</a>
        <a href="#system">How it works</a>
        <a href="#network">Network</a>
        <Link to="/login">Login</Link>
        <Link className="primary" to="/register">Get started <ArrowUpRight aria-hidden size={19} /></Link>
      </nav>
      <motion.div aria-hidden className="reading-rule" style={{ scaleX: scrollYProgress }} />
    </header>
  )
}

export function Landing() {
  const { scrollY, scrollYProgress } = useScroll()
  return (
    <div className="landing" id="top">
      <Navigation scrollYProgress={scrollYProgress} />
      <EditorialSequence scroll={scrollY} />
    </div>
  )
}
