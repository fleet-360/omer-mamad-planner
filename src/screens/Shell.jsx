// System shell: sidebar navigation, header with breadcrumbs, and the presenter's demo dock.
// Not part of the original design (which had one top bar listing every screen like slides).
// Colors use the design palette so every theme recolors them.
import { Fragment, useState } from 'react';
import { sx } from '../ui/dom.jsx';
import { titles } from '../app/title.js';
import { THEMES, getTheme, setTheme, onDark } from '../app/theme.js';

const GROUPS = [
  ['עבודה', [['projects', 'פרויקטים'], ['canvas', 'תכנון ובדיקה'], ['export', 'נספח ממ״ד להגשה']]],
  ['חשבון', [['billing', 'חיוב'], ['settings', 'תקן ובדיקות']]],
];
const LABEL = Object.fromEntries(GROUPS.flatMap(([, items]) => items));
const IN_PROJECT = ['canvas', 'export'];
const NEXT = <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" style={{ flex: 'none' }}><path d="M8 2L4 6l4 4" fill="none" stroke="currentColor" strokeWidth="1.7" /></svg>;
const TONE = {
  go: 'background:#4C6EF5;color:#fff;border:1px solid #4C6EF5',
  warn: 'background:#FFF4E6;color:#B84300;border:1px solid #F4D9B5',
  block: 'background:#FFF0F3;color:#C2255C;border:1px solid #F0C2D0',
};

/** The steps of the work, the current one marked, and the one button that leads on from it. */
function Flow({ flow }) {
  return (
    <>
      <div data-flow style={sx("display:flex;align-items:center;gap:6px;flex:none")}>
        {flow.steps.map((st, i) => (
          <Fragment key={st.n}>
            {i ? <span style={sx("width:16px;height:1px;background:" + (st.state === 'next' ? '#DEDCD5' : '#9AA8F5'))} /> : null}
            <button data-step={st.n} data-state={st.state} onClick={st.go || undefined} disabled={!st.go} title={st.go ? 'מעבר לשלב הזה' : undefined}
              style={sx("display:flex;align-items:center;gap:6px;height:30px;padding:0 9px 0 10px;border:0;background:" + (st.state === 'now' ? '#F2F4FF' : 'transparent')
                + ";font-size:12.5px;font-family:inherit;white-space:nowrap;" + (st.go ? "cursor:pointer;" : "cursor:default;")
                + (st.state === 'now' ? "color:#1A1A17;font-weight:600" : st.state === 'done' ? "color:#4A4943" : "color:#A8A69C"))}>
              <span style={sx("width:19px;height:19px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;font-size:10.5px;font-weight:700;"
                + (st.state === 'now' ? "background:#4C6EF5;color:#fff" : st.state === 'done' ? "background:#E4E8FD;color:#4C6EF5" : "background:#fff;color:#A8A69C;border:1px solid #DEDCD5"))}>{st.state === 'done' ? '✓' : st.n}</span>
              {st.label}
            </button>
          </Fragment>
        ))}
      </div>
      {flow.cta ? (
        <button data-cta={flow.cta.tone} onClick={flow.cta.go || undefined} className={flow.cta.tone === 'go' ? 'hv-1' : 'hv-5'}
          style={sx("height:34px;padding:0 14px;display:flex;align-items:center;gap:7px;font-size:12.5px;font-weight:600;font-family:inherit;white-space:nowrap;cursor:pointer;flex:none;" + TONE[flow.cta.tone])}>
          {flow.cta.label}
          {NEXT}
        </button>
      ) : null}
    </>
  );
}
export const PREAUTH = ['login', 'signup'];

const ITEM = "display:flex;align-items:center;width:100%;min-height:38px;padding:0 12px;border:0;font-size:13.5px;cursor:pointer;font-family:inherit;text-align:start;";
const ITEM_ON = ITEM + "background:#4C6EF5;color:#fff;font-weight:500";
const ITEM_OFF = ITEM + "background:transparent;color:#A8A69C";

const MOST = 6; // projects under the menu item; the rest are on the list itself

/** "פרויקטים" leads to the list, always. Under it the projects themselves, the one on the screen marked by its name. */
function ProjectsItem({ v }) {
  const [open, setOpen] = useState(() => { try { return localStorage.getItem('omer-menu') !== 'closed'; } catch (e) { return true; } });
  const fold = (on) => { setOpen(on); try { localStorage.setItem('omer-menu', on ? 'open' : 'closed'); } catch (e) { /* private mode */ } };
  const inside = ['wizard', 'rooms'].includes(v.screen);
  const all = [
    ...(v.draft && !v.myPlans.some((p) => v.draft.ids.includes(p.id)) ? [{ id: 'draft', name: v.draft.name, addr: v.draft.addr, file: v.draft.drawings, tag: 'טיוטה', open: v.draft.open }] : []),
    ...v.waiting.map((p) => ({ id: p.id, name: p.name, addr: p.addr, file: p.drawings, at: p.at, open: p.open })),
    ...v.myPlans.map((p) => ({ id: p.id, name: p.project, addr: p.addr, file: p.name, at: p.at, plan: true, open: p.open })),
  ];
  let here = all.find((x) => x.id === v.hereIs.find((id) => all.some((y) => y.id === id)));
  if (!here && inside) all.unshift(here = { id: 'new' }); // nothing filled in yet
  titles(all).forEach((t, i) => { all[i].label = t; });
  const list = all.slice(0, MOST);
  if (here && !list.includes(here)) list[MOST - 1] = here;
  const on = v.screen === 'projects' || (inside && !open);
  return (
    <>
      <div style={sx("display:flex;align-items:stretch")}>
        <button data-menu-projects aria-current={v.screen === 'projects' ? 'page' : undefined} onClick={() => { fold(true); v.go('projects'); }} className={on ? '' : 'hv-9'}
          style={sx(onDark(on ? ITEM_ON : ITEM_OFF) + ";flex:1;min-width:0" + (inside && open ? ";color:#F4F2ED" : ""))}>פרויקטים</button>
        {all.length ? (
          <button data-menu-fold aria-expanded={open} aria-label={open ? 'סגירת רשימת הפרויקטים' : 'פתיחת רשימת הפרויקטים'} onClick={() => fold(!open)} className="hv-9"
            style={sx("width:34px;flex:none;border:0;background:transparent;color:#A8A69C;cursor:pointer;display:flex;align-items:center;justify-content:center")}>
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" style={{ transform: open ? 'none' : 'rotate(90deg)', transition: 'transform .15s' }}><path d="M2 4l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.7" /></svg>
          </button>
        ) : null}
      </div>
      {open && list.length ? (
        <div data-menu-list style={sx("margin:2px 18px 6px 0;padding-right:8px;border-right:1px solid #3A3934;display:flex;flex-direction:column;gap:2px")}>
          {list.map((p) => {
            const now = p === here;
            return (
              <button key={p.id} data-menu-project={p.id} aria-current={now ? (inside ? 'page' : 'true') : undefined} title={[p.label, p.file].filter((x, i, a) => x && a.indexOf(x) === i).join(' · ')}
                onClick={now && (v.screen === 'canvas' || (v.screen === 'wizard' && !p.plan)) ? undefined : p.open} className={now && inside ? '' : 'hv-9'}
                style={sx(onDark(now && inside ? ITEM_ON : ITEM_OFF) + ";min-height:32px;padding:5px 10px;font-size:13px;gap:6px" + (now && !inside ? ";color:#F4F2ED;font-weight:600" : ""))}>
                <bdi style={sx("min-width:0;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow-wrap:anywhere;text-align:right;line-height:1.35")}>{p.label}</bdi>
                {p.tag ? <span style={sx("flex:none;font-size:11px;opacity:.75")}>{p.tag}</span> : null}
              </button>
            );
          })}
          {all.length > MOST ? <button data-menu-all onClick={() => v.go('projects')} className="hv-9" style={sx(onDark(ITEM_OFF) + ";min-height:30px;padding:0 10px;font-size:12px")}>כל הפרויקטים ({all.length})</button> : null}
        </div>
      ) : null}
    </>
  );
}

export function Sidebar({ v }) {
  return (
    <aside style={sx("width:232px;flex:none;position:sticky;top:0;height:100vh;background:#1A1A17;color:#F4F2ED;display:flex;flex-direction:column;padding:18px 12px")}>
      <div style={sx("display:flex;align-items:center;gap:10px;padding:0 6px 18px;border-bottom:1px solid #3A3934")}>
        <div style={sx("width:22px;height:22px;border:2px solid #4C6EF5;position:relative;flex:none")}>
          <div style={sx("position:absolute;inset:4px;background:#4C6EF5")} />
        </div>
        <div style={sx("min-width:0")}>
          <div style={sx("font-size:14.5px;font-weight:600;line-height:1.2")}>התקן עומר</div>
          <div style={sx("font-size:11.5px;color:#8C8A82")}>תכנון ממ״ד</div>
        </div>
      </div>
      <nav style={sx("flex:1;overflow:auto;padding-top:8px")}>
        {GROUPS.map(([group, items]) => (
          <Fragment key={group}>
            <div style={sx("font-size:11px;font-weight:600;color:#6B6A63;padding:16px 12px 6px;letter-spacing:.04em")}>{group}</div>
            {items.map(([k, label]) => k === 'projects' ? <ProjectsItem key={k} v={v} /> : (
              <button key={k} onClick={() => v.go(k)} style={sx(onDark(k === v.screen ? ITEM_ON : ITEM_OFF))} className={k === v.screen ? '' : 'hv-9'}>{label}</button>
            ))}
          </Fragment>
        ))}
      </nav>
      <div style={sx("display:flex;align-items:center;gap:10px;padding:14px 6px 0;border-top:1px solid #3A3934")}>
        <div style={sx("width:32px;height:32px;border-radius:50%;background:#3A3934;color:#F4F2ED;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:600;flex:none")}>{v.userInitials}</div>
        <div style={sx("flex:1;min-width:0")}>
          <div style={sx("font-size:13px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap")}>{v.userName}</div>
          <div style={sx("font-size:11.5px;color:#8C8A82;overflow:hidden;text-overflow:ellipsis;white-space:nowrap")}>{v.userSub}</div>
        </div>
        {v.guest ? null : <button onClick={v.logout} className="hv-9" style={sx("height:30px;padding:0 9px;border:1px solid #3A3934;background:transparent;color:#A8A69C;font-size:11.5px;cursor:pointer;font-family:inherit")}>התנתקות</button>}
      </div>
    </aside>
  );
}

export function Header({ v }) {
  const s = v.screen, form = v.wizSent ? v.wizProject || 'פרטי הפרויקט' : 'פרויקט חדש';
  const crumbs = s === 'wizard' ? ['פרויקטים', form]
    : s === 'rooms' ? ['פרויקטים', form, 'אישור ממ״דים']
    : v.flow ? ['פרויקטים', v.project.name].filter(Boolean)
    : IN_PROJECT.includes(s) ? ['פרויקטים', v.project.name, LABEL[s]]
    : [LABEL[s] || ''];
  return (
    <header style={sx("height:52px;flex:none;display:flex;align-items:center;gap:16px;padding:0 24px;background:#fff;border-bottom:1px solid #DEDCD5")}>
      <div style={sx("flex:1;min-width:0;display:flex;align-items:center;gap:8px;font-size:13.5px;white-space:nowrap;overflow:hidden")}>
        {crumbs.map((c, i) => (
          <Fragment key={i}>
            {i ? <span style={sx("color:#C9C6BC")}>/</span> : null}
            {i < crumbs.length - 1
              ? <button onClick={() => v.go(i === 0 ? 'projects' : s === 'rooms' ? 'wizard' : 'canvas')} style={sx("border:0;background:none;padding:0;color:#6B6A63;font-size:13.5px;cursor:pointer;font-family:inherit")}>{c}</button>
              : <span title={c} style={sx("color:#1A1A17;font-weight:600;overflow:hidden;text-overflow:ellipsis")}>{c}</span>}
          </Fragment>
        ))}
      </div>
      {v.flow ? (
        <span style={sx("display:inline-flex;align-items:center;gap:6px;flex:none")}>
          <span style={sx("width:7px;height:7px;border-radius:50%;background:" + v.project.statusColor)} />
          <select data-status value={v.project.statusKey} onChange={e => v.project.setStatus(e.target.value)} title="סטטוס השרטוט: טיוטה ← אושר ← נשלח לאורנים ← הוגש"
            style={sx("height:28px;padding:0 4px;border:1px solid #DEDCD5;background:#fff;font-size:12px;font-family:inherit;color:" + v.project.statusColor)}>
            {v.project.statusOptions.map(o => <option key={o.k} value={o.k}>{o.label}</option>)}
          </select>
        </span>
      ) : null}
      {v.flow ? <Flow flow={v.flow} /> : null}
      {IN_PROJECT.includes(s) && !v.flow ? (
        <span style={sx("display:inline-flex;align-items:center;gap:6px;font-size:12px;color:#4A4943")}>
          <span style={sx("width:7px;height:7px;border-radius:50%;background:" + v.project.statusColor)} />{v.project.status}
        </span>
      ) : null}
    </header>
  );
}

const PILL = (on) => "padding:5px 10px;border:0;cursor:pointer;font-size:12px;font-family:inherit;" + (on ? "background:#4C6EF5;color:#fff" : "background:transparent;color:#4A4943");
const THEME_LABEL = { studio: 'Studio', deck: 'Deck', omer: 'Omer', oranim: 'Oranim', atelier: 'Atelier' };

const SHOW_TOOLS = typeof location !== 'undefined' && /[?&]tools\b/.test(location.search);

/** Presenter tools, kept out of the system UI: visual style, design variants, pre-login screens. */
export function DemoDock({ v }) {
  const [open, setOpen] = useState(false);
  if (!SHOW_TOOLS) return null; // presenters open the page with ?tools
  const row = "display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 0;border-top:1px solid #EDEBE4";
  const seg = "display:flex;border:1px solid #DEDCD5;border-radius:3px;overflow:hidden";
  return (
    <div style={sx("position:fixed;bottom:16px;inset-inline-end:16px;z-index:90;display:flex;flex-direction:column;align-items:flex-end;gap:8px")}>
      {open ? (
        <div style={sx("width:280px;background:#fff;border:1px solid #DEDCD5;box-shadow:0 12px 32px rgba(26,26,23,.14);padding:12px 14px;font-size:12.5px;color:#4A4943")}>
          <div style={sx("font-size:13px;font-weight:600;color:#1A1A17;padding-bottom:8px")}>כלי הדגמה</div>
          <div style={sx(row)}>
            <span>סגנון</span>
            <select value={getTheme()} onChange={(e) => setTheme(e.target.value)} style={sx("height:30px;padding:0 6px;border:1px solid #DEDCD5;border-radius:3px;background:#fff;font-size:12px")}>
              {THEMES.map((t) => <option key={t} value={t}>{THEME_LABEL[t]}</option>)}
            </select>
          </div>
          {v.variantSwitch ? (
            <div style={sx(row)}>
              <span>{v.variantLabel}</span>
              <div style={sx(seg)}>
                <button onClick={v.setVarA} style={sx(PILL(v.varAStyle.includes('#4C6EF5')))}>א</button>
                <button onClick={v.setVarB} style={sx(PILL(v.varBStyle.includes('#4C6EF5')))}>ב</button>
              </div>
            </div>
          ) : null}
          <div style={sx(row + ";flex-wrap:wrap")}>
            <span>מסכים לפני כניסה</span>
            <div style={sx("display:flex;gap:6px")}>
              {PREAUTH.map((k) => <button key={k} onClick={() => v.go(k)} style={sx("border:0;background:none;padding:0;color:#4C6EF5;font-size:12px;cursor:pointer;font-family:inherit")}>{k === 'login' ? 'התחברות' : 'הרשמה'}</button>)}
            </div>
          </div>
        </div>
      ) : null}
      <button onClick={() => setOpen(!open)} style={sx("height:32px;padding:0 14px;border:1px solid #DEDCD5;background:#fff;color:#4A4943;font-size:12px;cursor:pointer;box-shadow:0 4px 14px rgba(26,26,23,.1);font-family:inherit")}>הדגמה</button>
    </div>
  );
}
