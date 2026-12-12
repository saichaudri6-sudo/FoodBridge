import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, X } from 'lucide-react'
import { getCountries, getCountryCallingCode, parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js/max'
import { Input } from '../../components/ui'

const flags = import.meta.glob<string>('/node_modules/country-flag-icons/3x2/*.svg', {
  eager: true, import: 'default', query: '?no-inline',
})
const names = new Intl.DisplayNames('en', { type: 'region' })
const countries = getCountries().map(code => ({
  code,
  name: names.of(code) ?? code,
  dial: '+' + getCountryCallingCode(code),
  flag: flags[`/node_modules/country-flag-icons/3x2/${code}.svg`],
})).sort((a, b) => a.name.localeCompare(b.name, 'en'))

function internationalNumber(raw: string, country: CountryCode) {
  const phone = parsePhoneNumberFromString(raw.trim(), { defaultCountry: country, extract: false })
  return phone?.country === country && !phone.ext && phone.isValid() && /^\+[1-9]\d{1,14}$/.test(phone.number)
    ? phone.number : ''
}

export default function PhoneField({ initialValue = '' }: { initialValue?: string }) {
  const [initial] = useState(() => parsePhoneNumberFromString(initialValue, 'IN'))
  const [selected, select] = useState(countries.find(item => item.code === (initial?.country ?? 'IN'))!)
  const [query, search] = useState('')
  const [index, setIndex] = useState(0)
  const [raw, setRaw] = useState(initial?.formatNational() ?? initialValue)
  const [touched, setTouched] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const number = internationalNumber(raw, selected.code)
  const error = number || !raw ? '' : `Enter a valid phone number for ${selected.name} (${selected.dial}).`
  const term = query.trim().toLowerCase()
  const matches = countries.filter(item => item.name.toLowerCase().includes(term) ||
    item.code.toLowerCase() === term || item.dial.startsWith(term.startsWith('+') ? term : '+' + term))

  useEffect(() => { input.current?.setCustomValidity(error) }, [error])
  useEffect(() => {
    if (dialog.current?.open) list.current?.children[index]?.scrollIntoView({ block: 'nearest' })
  }, [index, query])

  function choose(i: number) {
    if (!matches[i]) return
    select(matches[i])
    dialog.current?.close()
    input.current?.focus()
  }

  return (
    <div>
      <label htmlFor="phone">Phone number</label>
      <div className="dial-field">
        <button type="button" aria-label={`Choose country, ${selected.name} ${selected.dial}`} aria-haspopup="dialog"
          onClick={() => {
            search('')
            setIndex(countries.indexOf(selected))
            dialog.current?.showModal()
            dialog.current?.querySelector('input')?.focus()
          }}>
          <img alt="" src={selected.flag} />{selected.dial}<ChevronDown aria-hidden size={16} />
        </button>
        <Input id="phone" ref={input} required type="tel" autoComplete="tel-national"
          value={raw} onChange={e => setRaw(e.target.value)} onBlur={() => setTouched(true)}
          onInvalid={() => setTouched(true)} aria-invalid={touched && !!error}
          aria-describedby={touched && error ? 'phone-error' : undefined} />
        <input type="hidden" name="phone" value={number} />
      </div>
      {touched && error && <p role="alert" id="phone-error" className="text-sm mt-2">{error}</p>}
      <dialog ref={dialog} className="country-picker" aria-labelledby="country-heading">
        <div className="flex items-center justify-between pl-4">
          <h2 id="country-heading" className="meta">Country / dialing code</h2>
          <button type="button" aria-label="Close" className="p-3" onClick={() => dialog.current?.close()}><X aria-hidden /></button>
        </div>
        <Input type="search" role="combobox" aria-label="Search countries or calling codes"
          placeholder="Search country or code" aria-expanded="true" aria-controls="countries"
          aria-autocomplete="list" aria-activedescendant={matches[index] ? 'choice-' + matches[index].code : undefined}
          value={query} onChange={e => { search(e.target.value); setIndex(0) }}
          onKeyDown={e => {
            if (e.key === 'Escape') { e.preventDefault(); dialog.current?.close() }
            if (e.key === 'Enter') { e.preventDefault(); choose(index) }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              setIndex(Math.max(0, Math.min(matches.length - 1, index + (e.key === 'ArrowDown' ? 1 : -1))))
            }
          }} />
        <div role="listbox" aria-label="Countries" id="countries" ref={list}>
          {matches.map((item, i) => (
            <div key={item.code} id={'choice-' + item.code} role="option" aria-selected={selected === item}
              data-active={index === i} onClick={() => choose(i)}>
              <img loading="lazy" alt="" src={item.flag} />
              <span>{item.name}</span>
              {selected === item && <Check aria-hidden size={18} />}
              <span className="font-mono">{item.dial}</span>
            </div>
          ))}
        </div>
        {!matches.length && <p className="p-4" role="status">No matching countries.</p>}
      </dialog>
    </div>
  )
}
