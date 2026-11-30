import { useState } from 'react';
import { Activity, AlertTriangle, Check, CheckCheck, Clock3, GitBranch, Layers3, Radio, Search, ShieldCheck } from 'lucide-react';
import type { Operation, Snapshot } from '../../../packages/contracts/src/index.ts';
import { labels } from '../../../packages/contracts/src/index.ts';
import { span, time } from './api';
import { Status } from './App';
import './production.css';

type Props = {
  s: Snapshot;
  focused: string;
  onFocus: (id: string) => void;
  openIncident: (id: string) => void;
  openEquipment: (id: string) => void;
};

const shortNames: Record<string, string> = {
  prep: 'Подготовка', furnace: 'Нагрев', hydro: 'Гидросбив',
  intermediate: 'Пром. группа', finishing: 'Чистовая', rkb: 'РКБ', cut: 'Резка',
  cooling: 'Охлаждение', packaging: 'Пакетировка', weigh: 'Взвешивание', warehouse: 'Склад',
  roller: 'Роликовая печь', 'small-mills': 'Группы клетей', calibration: 'Калибрование', 'small-finish': 'Отделка и передача',
};
const productionNames: Record<string, string> = {
  running: 'Работа', gap: 'Пауза цикла', waiting: 'Ждёт металл', blocked: 'Блокировка', stopped: 'Остановка',
};

/** Equipment symbols share a baseline, with distinct mechanical silhouettes. */
export function MachineSymbol({ id }: { id: string }) {
  const rolling = /^R[1-6]$/.test(id);
  const conveyor = <g className="symbol-conveyor"><path d="M5 37h70" />{[10, 22, 34, 46, 58, 70].map(x => <circle key={x} cx={x} cy="40" r="2" />)}</g>;
  let drawing;
  if (id === 'prep') drawing = <><path d="M14 13h41v5H14zm4 8h41v5H18zm-7 8h41v5H11z" className="symbol-metal"/><path d="M66 11v22m-5-22h10m-10 22h10"/>{conveyor}</>;
  else if (id === 'furnace' || id === 'roller') drawing = <><path d="M9 34V10h60v24M9 15h60M17 15v19m15-19v19m16-19v19m15-19v19"/><path d="M23 29q-5-4 0-10q5 6 0 10zm16 0q-5-4 0-10q5 6 0 10zm16 0q-5-4 0-10q5 6 0 10z" className="symbol-heat"/>{conveyor}</>;
  else if (id === 'hydro') drawing = <><path d="M12 8h55v5H12zm8 5v5m12-5v5m14-5v5m12-5v5"/><path d="m20 22-5 9m5-9v9m0-9 5 9m7-9-5 9m5-9v9m0-9 5 9m9-9-5 9m5-9v9m0-9 5 9m7-9-5 9m5-9v9m0-9 5 9" className="symbol-water"/>{conveyor}</>;
  else if (rolling) drawing = <><path d="M21 5h33v31H21zM17 5h41m-41 31h41"/><circle cx="37.5" cy="15" r="6"/><circle cx="37.5" cy="27" r="6"/><circle cx="37.5" cy="15" r="1.5"/><circle cx="37.5" cy="27" r="1.5"/><path d="M54 14h7v14h-7m7-11h9v8h-9M5 21h66" className="symbol-stock"/></>;
  else if (id === 'rkb' || id === 'calibration') drawing = <><circle cx="40" cy="22" r="18" strokeDasharray="2 3"/><circle cx="40" cy="10" r="7"/><circle cx="29" cy="29" r="7"/><circle cx="51" cy="29" r="7"/><circle cx="40" cy="22" r="3" className="symbol-metal"/><path d="M9 22h11m40 0h11"/></>;
  else if (id === 'cut') drawing = <><path d="M12 7h56v5H12zm6 5v22m44-22v22M18 34h44M25 13l30 12-3 4-30-12z"/><path d="M6 29h68" className="symbol-stock"/>{conveyor}</>;
  else if (id === 'cooling') drawing = <><path d="M7 10h66v24H7z"/>{[15,25,35,45,55,65].map(x=><path key={x} d={`M${x} 10v24`}/>)}<path d="M13 17h54m-54 9h54" className="symbol-stock"/><path d="m19 4 3-3m16 3 3-3m16 3 3-3M15 34v7m50-7v7"/></>;
  else if (id === 'packaging' || id === 'small-finish') drawing = <><path d="m18 18 10-10h25l10 10v13H18z"/>{[24,34,44,54].map(x=><circle key={x} cx={x} cy="25" r="4"/>)}{[29,39,49].map(x=><circle key={x} cx={x} cy="17" r="4"/>)}<path d="M31 6v27m18-27v27" className="symbol-band"/>{conveyor}</>;
  else if (id === 'weigh') drawing = <><path d="M10 28h60v5H10zm9 5v7m42-7v7M23 20h34v8H23zM50 6h20v12H50zm10 12v10"/><path d="M54 10h10m-10 4h6" className="symbol-display"/>{conveyor}</>;
  else if (id === 'warehouse') drawing = <><path d="M8 37V15L40 3l32 12v22M18 37V18h44v19M18 25h44m-44 7h44M28 18v19m23-19v19"/><path d="M21 21h4m6 0h15m9 0h4M21 29h4m6 0h15m9 0h4" className="symbol-stock"/></>;
  else drawing = <>{[10,31,52].map(x=><g key={x}><path d={`M${x} 6h17v30H${x}z`}/><circle cx={x+8.5} cy="15" r="5"/><circle cx={x+8.5} cy="27" r="5"/></g>)}<path d="M3 21h74" className="symbol-stock"/></>;
  return <svg viewBox="0 0 80 46" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{drawing}</svg>;
}

function FlowNode({ o, s, selected, onSelect, inactive = false }: {
  o: Operation; s: Snapshot; selected: boolean; onSelect: () => void; inactive?: boolean;
}) {
  const state = s.control.frame?.operations.find(x => x.id === o.id);
  const technical = state?.technical ?? 'unknown';
  const count = state?.units.length ?? 0;
  const rolling = /^R[1-6]$/.test(o.id);
  return <button
    className={`flow-node tech-${technical}${selected ? ' is-selected' : ''}${inactive ? ' is-inactive' : ''}${count ? ' has-metal' : ''}`}
    aria-pressed={selected}
    aria-label={`${o.name}. ${labels[technical]}. ${inactive ? 'Вне задания' : labels[state?.production ?? 'unknown']}${o.buffer ? `. Накопитель ${count} из ${o.capacity}` : ''}`}
    title={`${o.name} · ${labels[technical]} · ${labels[state?.production ?? 'unknown']}`}
    onClick={onSelect}
  >
    <span className="flow-node-heading"><b>{rolling ? `Клеть ${o.id.slice(1)}` : shortNames[o.id] ?? o.name}</b>{technical === 'fault' || technical === 'warning' ? <AlertTriangle size={13}/> : selected ? <Check size={13}/> : null}</span>
    <span className="flow-symbol"><MachineSymbol id={o.id}/>{count > 0 && <span className="metal-presence" title={`${count} ед. металла`}/>}</span>
    <span className={`flow-state state-${state?.production ?? 'unknown'}`}>{technical === 'fault' ? 'Неисправность' : inactive ? 'Вне задания' : productionNames[state?.production ?? ''] ?? 'Нет данных'}</span>
    {o.buffer && !inactive && <span className="flow-buffer"><span>Очередь <b>{count}/{o.capacity}</b></span><span className="flow-buffer-slots">{Array.from({length:o.capacity}, (_, i)=><i key={i} className={i < count ? 'is-filled' : ''}/>)}</span></span>}
  </button>;
}

export function ProductionPage({ s, focused, onFocus, openIncident, openEquipment }: Props) {
  const f = s.control.frame;
  const order = s.orders.find(o => o.id === f?.orderId) ?? s.orders[0];
  const route = f?.route ?? order.route;
  const op = f?.operations.find(o => o.id === focused);
  const equipment = s.equipment.find(e => e.id === focused);
  const definition = s.operations.find(o => o.id === focused);
  const common = s.operations.filter(o => o.route === 'common');
  const medium = s.operations.filter(o => o.route === 'medium' && (o.id !== 'rkb' || route !== 'medium' || order.useRkb));
  const small = s.operations.filter(o => o.route === 'small');
  const alerts = s.incidents.filter(i => !i.end);
  const focusedIncidents = alerts.filter(i => i.equipmentId === focused);
  const inactive = definition?.route !== 'common' && definition?.route !== route;
  const diagnostics = s.latest.filter(x => x.pointId.startsWith(`${focused}-`) && x.metric === 'vibrationVelocityRms');
  const validDiagnostics = diagnostics.filter(x => x.quality === 'good' && (f?.time ?? 0) - Date.parse(x.measuredAt) <= (s.points.find(p=>p.id === x.pointId)?.staleMs ?? 5000));
  const maxVib = validDiagnostics.length ? Math.max(...validDiagnostics.map(x => x.value)) : null;
  const [showLegend, setShowLegend] = useState(false);
  const nodes = (items: Operation[], isInactive = false) => items.map(o => <FlowNode key={o.id} o={o} s={s} selected={focused === o.id} onSelect={() => onFocus(o.id)} inactive={isInactive}/>);
  const flowProgress = Math.min(100, order.actual / Math.max(1, order.plan) * 100);
  const MetricIcon = f?.routeUnavailable ? AlertTriangle : Activity;

  return <div className="production-screen">
    <div className="production-metrics">
      <article className={`production-metric route-metric ${f?.routeUnavailable ? 'metric-stopped' : ''}`}><span className="metric-label"><MetricIcon size={16}/>Активный маршрут</span><strong>{f?.routeUnavailable ? 'Остановка' : f?.mode !== 'production' ? labels[f?.mode ?? 'off'] : 'В работе'}</strong><span className="metric-caption">{labels[route]} · {order.profile}</span></article>
      <article className="production-metric"><span className="metric-label"><Clock3 size={16}/>Простой за смену</span><strong>{span(s.analytics.routeMs)}</strong><span className="metric-caption">{s.analytics.count} остановок · без двойного учёта</span></article>
      <article className="production-metric"><span className="metric-label"><Layers3 size={16}/>Выпуск по заданию</span><strong>{order.actual}<small> / {order.plan} ед.</small></strong><div className="production-progress" role="progressbar" aria-label="Выполнение задания" aria-valuenow={order.actual} aria-valuemin={0} aria-valuemax={order.plan}><span style={{width:`${flowProgress}%`}}/></div></article>
      <article className="production-metric"><span className="metric-label"><Radio size={16}/>Полнота диагностики</span><strong>{Math.round(s.analytics.completeness * 100)}<small> %</small></strong><span className="metric-caption">186 точек · {f?.diagnosticsAvailable ? 'поток доступен' : 'поток потерян'}</span></article>
    </div>

    <div className="production-layout">
      <section className="process-panel" aria-label="Производственная мнемосхема">
        <div className="process-heading"><div><h2>Путь металла</h2><p>От заготовки до готового проката</p></div><button className="legend-toggle" aria-expanded={showLegend} onClick={()=>setShowLegend(v=>!v)}>Условные обозначения</button></div>
        {showLegend && <div className="process-legend"><span><i className="legend-ready"/>Исправно</span><span><i className="legend-warning"/>Предупреждение</span><span><i className="legend-fault"/>Неисправность</span><span><i className="legend-metal"/>Металл в операции</span><span><i className="legend-selected"/>Выбранный узел</span></div>}
        <div className="production-order-strip"><div><span className="order-tag">{order.id}</span><strong>{order.source}</strong><span className="order-separator">/</span><span>{order.section}</span></div><span>Партия <b>{order.batchId}</b></span></div>
        <div className="process-map">
          <div className="process-section-heading"><h3>Общий участок</h3><span>Подача и подготовка <span className="heading-path-line"/> Черновая группа № 1–6</span></div>
          <div className="common-flow flow-row">{nodes(common)}</div>
          <div className="route-junction" aria-label={`Разветвление: выбран ${labels[route].toLowerCase()} маршрут`}><svg viewBox="0 0 1000 32" preserveAspectRatio="none" aria-hidden="true"><path d="M950 0v13H12v19"/><path d="m8 27 4 4 4-4"/></svg><span><GitBranch size={13}/>Маршрут определён заданием</span></div>
          <div className="route-branches">
            <section className={`route-lane ${route === 'medium' ? 'lane-active' : 'lane-inactive'}`} aria-label="Среднесортная линия">
              <div className="route-lane-heading"><div><span className="branch-connector"/><h3>Среднесортная линия</h3></div><span className={`route-label ${route === 'medium' ? 'route-label-active' : ''}`}>{route === 'medium' ? <><Check size={12}/>Активный маршрут</> : 'Вне задания'}</span></div>
              <div className="medium-flow flow-row">{nodes(medium, route !== 'medium')}</div>
            </section>
            <section className={`route-lane ${route === 'small' ? 'lane-active' : 'lane-inactive'}`} aria-label="Мелкосортная линия">
              <div className="route-lane-heading"><div><span className="branch-connector"/><h3>Мелкосортная линия</h3></div><span className={`route-label ${route === 'small' ? 'route-label-active' : ''}`}>{route === 'small' ? <><Check size={12}/>Активный маршрут</> : 'Вне задания'}</span></div>
              <div className="small-flow flow-row">{nodes(small, route !== 'small')}</div>
            </section>
          </div>
        </div>
        <div className="process-footer"><span><i className="metal-sample"/>Металл в операции</span><span>Получатель: <b>{order.recipient}</b></span><span>Обновлено {time(f?.time, true)} МСК</span></div>
      </section>

      <aside className="production-inspector" aria-label="Сведения о выбранном оборудовании">
        <section className="inspector-panel">
          <div className="inspector-heading"><span>ВЫБРАННЫЙ УЗЕЛ</span><span className="equipment-code">{focused}</span></div>
          <div className={`inspector-equipment tech-${op?.technical ?? 'unknown'}`}><MachineSymbol id={focused}/><div><h2>{equipment?.name ?? focused}</h2><p>{definition?.route === 'common' ? 'Общий участок' : `${labels[definition?.route ?? 'medium']} маршрут`}</p></div></div>
          <div className="inspector-statuses"><Status value={op?.technical ?? 'unknown'}/>{inactive && <span className="inactive-note">Вне задания</span>}</div>
          <dl className="inspector-values"><div><dt>Производство</dt><dd className={op?.production === 'blocked' || op?.production === 'stopped' ? 'value-alert' : ''}>{labels[op?.production ?? 'unknown']}</dd></div><div><dt>Готовность</dt><dd>{op?.ready ? 'Готово' : 'Не готово'}</dd></div><div><dt>Передано</dt><dd>{op?.completed ?? 0}<small> ед.</small></dd></div>{definition?.buffer && <div><dt>Накопитель</dt><dd>{op?.units.length ?? 0}<small> / {definition.capacity} ед.</small></dd></div>}{diagnostics.length > 0 && <div><dt>Вибрация, макс.</dt><dd className={maxVib !== null && maxVib > 4.5 ? 'value-alert' : ''}>{maxVib?.toFixed(2) ?? 'Нет данных'}{maxVib !== null && <small> mm/s</small>}</dd></div>}</dl>
          {focusedIncidents.map(i=><button className="focused-incident" key={i.id} onClick={()=>openIncident(i.id)}><AlertTriangle size={16}/><span>{i.reason}<small>Открыть инцидент · {time(i.start,true)}</small></span></button>)}
          <button className="primary full inspector-action" onClick={()=>openEquipment(focused)}><Search size={16}/>Сигналы оборудования</button>
        </section>
        <section className="inspector-panel attention-panel"><div className="attention-heading"><h2>Требуют внимания</h2><span className={alerts.length ? 'attention-count has-alerts' : 'attention-count'}>{alerts.length}</span></div>{alerts.length ? <div className="attention-items">{alerts.slice(0,4).map(i=><button key={i.id} className="attention-item" onClick={()=>openIncident(i.id)}><AlertTriangle size={16}/><span><b>{s.equipment.find(e=>e.id===i.equipmentId)?.name ?? i.equipmentId}</b><span>{i.reason}</span><small>{time(i.start,true)} · {i.routeImpact ? 'Влияет на маршрут' : 'Неактивная ветвь'}</small></span></button>)}</div> : <div className="attention-clear"><CheckCheck size={22}/><div><b>Открытых инцидентов нет</b><p>Маршрут под наблюдением</p></div></div>}</section>
        <div className="production-hint"><ShieldCheck size={16}/><p>Выберите узел на схеме, чтобы проверить состояние, сигналы и связанные инциденты.</p></div>
      </aside>
    </div>
  </div>;
}
