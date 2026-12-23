import { useEffect, useRef, useState } from 'react'
import { Check, ChevronDown, MapPin } from 'lucide-react'
import { zones, type Zone } from './zones'

export default function ZonePicker({ zone, onZone }: { zone: Zone; onZone: (zone: Zone) => void }) {
    const [open, setOpen] = useState(false)
    const [range, setRange] = useState(zone.range)
    const root = useRef<HTMLDivElement>(null)
    const button = useRef<HTMLButtonElement>(null)
    useEffect(() => {
        if (!open) return
        const dismiss = (event: PointerEvent) => {
            if (!root.current?.contains(event.target as Node)) setOpen(false)
        }
        document.addEventListener('pointerdown', dismiss)
        return () => document.removeEventListener('pointerdown', dismiss)
    }, [open])
    return <div className="picker" ref={root}
        onBlur={e => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}
        onKeyDown={e => { if (e.key === 'Escape') { setOpen(false); button.current?.focus() } }}>
        <button ref={button} className="area" type="button" aria-expanded={open} aria-label={'Canvia de zona · ' + zone.range + ' · ' + zone.label}
            onClick={() => { setRange(zone.range); setOpen(!open) }}>
            <MapPin size={16}/><span>{zone.label}</span><ChevronDown size={14}/>
        </button>
        {open && <div className="zone-menu">
            <div className="ranges" role="group" aria-label="Serralada">
                {(['Pirineus','Alps'] as const).map(item => <button key={item} type="button" aria-pressed={range === item}
                    onClick={() => setRange(item)}>{item}</button>)}
            </div>
            {zones.filter(z => z.range === range).map(z => <button type="button" key={z.id} aria-pressed={z.id === zone.id}
                onClick={() => {
                    setOpen(false)
                    button.current?.focus()
                    if (z.id !== zone.id) onZone(z)
                }}>{z.label}{zone.id === z.id && <Check size={17}/>}</button>)}
        </div>}
    </div>
}
