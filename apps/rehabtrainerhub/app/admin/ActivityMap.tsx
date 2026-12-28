'use client';

import { useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { GetDirectionalActivityId, GetNearestActivityId, type ActivityMapCategory, type ActivityMapEntry } from './activityMapModel';
import styles from './ActivityMap.module.css';

const copy = {
  title: '活動地圖',
  categories: '篩選分類',
  keyboard: '選取地圖上的標記。使用鍵盤時，按方向鍵移動，再按 Enter 或空白鍵選取。',
  caption: '距離越近，活動內容越相近，連線為相似度前 3 名。位置由活動標籤計算，不代表個人能力或練習建議。',
  empty: '目前沒有可顯示的活動。',
  mapError: '活動地圖資料有誤，請從訓練大廳瀏覽活動。',
};
const plotInset = 0.09;
const plotSpan = 1 - 2 * plotInset;
const hitDiameter = 44;
const categoryShapes = {
  motor: 'M 0 -9 A 9 9 0 1 1 0 9 A 9 9 0 1 1 0 -9 Z',
  mouth: 'M -7 -7 H 7 V 7 H -7 Z',
  brain: 'M 0 -10 L 8 6 H -8 Z',
  vision: 'M 0 -10 L 10 0 L 0 10 L -10 0 Z',
} satisfies Record<ActivityMapCategory['id'], string>;

function PlotCoordinate(value: number) {
  return `${100 * (plotInset + plotSpan * value)}%`;
}

function CategorySymbol({ category }: { category: ActivityMapCategory }) {
  return (
    <svg className={styles.symbol} style={category.style} viewBox="-12 -12 24 24" aria-hidden="true" focusable="false">
      <path d={categoryShapes[category.id]} />
    </svg>
  );
}

export function ActivityMap({ activities, categories, selectedId, onSelect }: {
  activities: readonly ActivityMapEntry[] | null;
  categories: readonly ActivityMapCategory[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <section aria-label={copy.title}>
      {activities === null ? <p className={styles.notice} role="alert">{copy.mapError}</p>
        : activities.length === 0 ? <p className={styles.notice}>{copy.empty}</p>
          : <ActivityMapExplorer activities={activities} categories={categories} selectedId={selectedId} onSelect={onSelect} />}
    </section>
  );
}

function ActivityMapExplorer({ activities, categories, selectedId, onSelect }: {
  activities: readonly ActivityMapEntry[];
  categories: readonly ActivityMapCategory[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const [enabled, setEnabled] = useState(() => categories.map(({ id }) => id));
  const [rovingId, setRovingId] = useState(selectedId);
  const [shownSelectedId, setShownSelectedId] = useState(selectedId);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const markers = useRef(new Map<string, HTMLButtonElement>());
  const plot = useRef<HTMLDivElement>(null);

  // A selection made outside the map also moves the tab stop.
  if (shownSelectedId !== selectedId) {
    setShownSelectedId(selectedId);
    setRovingId(selectedId);
  }

  const byId = new Map(activities.map(activity => [activity.id, activity]));
  const byCategory = new Map(categories.map(category => [category.id, category]));
  const selected = byId.get(selectedId);
  const tabStopId = byId.has(rovingId) ? rovingId : activities[0].id;
  const previewId = hoverId ?? focusedId ?? selectedId;
  const readout = byId.get(previewId);
  const readoutCategory = readout ? byCategory.get(readout.category) : undefined;
  const neighbors = selected?.neighborIds.flatMap(id => {
    const activity = byId.get(id);
    return activity ? [activity] : [];
  }) ?? [];

  function HandleMarkerKey(event: KeyboardEvent<HTMLButtonElement>, id: string) {
    const next = GetDirectionalActivityId(activities, id, event.key);
    if (!next) return;
    event.preventDefault();
    markers.current.get(next)?.focus();
  }

  function FindPointerTarget(clientX: number, clientY: number) {
    const rect = plot.current?.getBoundingClientRect();
    if (!rect?.width) return null;
    const x = ((clientX - rect.left) / rect.width - plotInset) / plotSpan;
    const y = ((clientY - rect.top) / rect.height - plotInset) / plotSpan;
    const radius = hitDiameter / (2 * rect.width * plotSpan);
    return GetNearestActivityId(activities, [x, y], radius);
  }

  function HandleMarkerClick(event: MouseEvent<HTMLButtonElement>, id: string) {
    const target = event.detail === 0 ? id : FindPointerTarget(event.clientX, event.clientY);
    if (!target) return;
    onSelect(target);
    markers.current.get(target)?.focus({ preventScroll: true });
  }

  function HandlePlotPointer(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse') setHoverId(FindPointerTarget(event.clientX, event.clientY));
  }

  return (
    <>
      <fieldset className={styles.filters}>
        <legend>{copy.categories}</legend>
        <div className={styles.chips}>
          {categories.map(category => (
            <label className={styles.chip} key={category.id}>
              <input type="checkbox" data-map-filter={category.id} checked={enabled.includes(category.id)}
                onChange={event => {
                  const checked = event.currentTarget.checked;
                  setEnabled(previous => checked ? [...previous, category.id] : previous.filter(id => id !== category.id));
                }} />
              <CategorySymbol category={category} />
              {category.label['zh-TW']}
            </label>
          ))}
        </div>
      </fieldset>

      <p className="sr-only" role="status">{selected?.title['zh-TW']}</p>
      <figure className={styles.figure}>
        <p className={styles.hint} id="activity-map-instructions">{copy.keyboard}</p>
        <p className={styles.readout} data-map-readout="">
          {readout && readoutCategory && <><CategorySymbol category={readoutCategory} /><span>{previewId === selectedId ? '已選：' : '預覽：'}{readout.title['zh-TW']}</span></>}
        </p>
        <div ref={plot} className={styles.plot} role="group" aria-label={copy.title} aria-describedby="activity-map-instructions activity-map-caption"
          onPointerMove={HandlePlotPointer} onPointerLeave={() => setHoverId(null)}>
          <svg className={styles.svg} aria-hidden="true" focusable="false">
            <line className={styles.axes} x1={PlotCoordinate(0)} y1={PlotCoordinate(0)} x2={PlotCoordinate(0)} y2={PlotCoordinate(1)} />
            <line className={styles.axes} x1={PlotCoordinate(0)} y1={PlotCoordinate(1)} x2={PlotCoordinate(1)} y2={PlotCoordinate(1)} />
            {selected && neighbors.map(neighbor => (
              <line className={styles.line} data-map-line="" key={neighbor.id}
                x1={PlotCoordinate(selected.point[0])} y1={PlotCoordinate(selected.point[1])}
                x2={PlotCoordinate(neighbor.point[0])} y2={PlotCoordinate(neighbor.point[1])} />
            ))}
            {activities.map(activity => (
              <g key={activity.id} className={styles.dot} data-map-dot={activity.id} data-category={activity.category}
                data-dimmed={!enabled.includes(activity.category)} style={{
                  ...byCategory.get(activity.category)?.style,
                  transform: `translate(${PlotCoordinate(activity.point[0])}, ${PlotCoordinate(activity.point[1])})`,
                }}>
                <path d={categoryShapes[activity.category]} />
              </g>
            ))}
            {activities.filter(({ id }) => id === selectedId || id === hoverId).map(({ id, point }) => (
              <circle key={id} className={id === selectedId ? styles.selectedRing : styles.hoverRing} r="12"
                cx={PlotCoordinate(point[0])} cy={PlotCoordinate(point[1])} />
            ))}
          </svg>
          {activities.map(({ id, point, title, category }) => (
            <button type="button" key={id} data-map-marker={id} data-category={category}
              className={styles.marker} aria-label={`${title['zh-TW']} (${byCategory.get(category)?.label['zh-TW'] ?? ''})`}
              aria-pressed={selectedId === id} tabIndex={tabStopId === id ? 0 : -1}
              style={{ left: PlotCoordinate(point[0]), top: PlotCoordinate(point[1]), width: hitDiameter, height: hitDiameter }}
              ref={button => { if (button) markers.current.set(id, button); else markers.current.delete(id); }}
              onFocus={() => { setRovingId(id); setFocusedId(id); }} onBlur={() => setFocusedId(null)}
              onKeyDown={event => HandleMarkerKey(event, id)}
              onClick={event => HandleMarkerClick(event, id)} />
          ))}
        </div>
        <figcaption className={styles.caption} id="activity-map-caption">{copy.caption}</figcaption>
      </figure>
    </>
  );
}
