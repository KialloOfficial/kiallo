import React, { useEffect, useRef, useState } from 'react';
import samples from './samples.json';
import './studio.css';

const base = import.meta.env.BASE_URL + 'assets/studio/';
const model = base + 'kiallo-starlight-a18-1.vrm';
const text = {
  zh: {
    title: '星光礼服 · 3D 模型',
    withVoice: '搭配声音试听',
    withModel: '搭配模型预览',
    voice: '声音参考',
    info: '普通话 · AI 合成',
    help: '开启 3D 后再试听，就能看到她的口型和表情。',
    names: ['初次见面', '小惊喜', '一起散步'],
    play: '播放',
    pause: '暂停',
    download: '下载',
    seek: '播放位置',
    error: '暂时无法播放，请重试或下载 MP3。',
    still: '四面预览',
    zoom: ['半身', '全身'],
    sides: ['正面', '左侧', '背面', '右侧'],
    previous: '向左转',
    next: '向右转',
    front: '回到正面',
    rotate: '自动旋转',
    stop: '停止旋转',
    load: '开启 3D',
    exit: '关闭 3D',
    cancel: '取消',
    loading: '正在加载',
    prepare: '正在准备模型',
    failed: '3D 加载失败，仍可查看四面预览并试听。',
    retry: '重试',
    drag: '左右拖动旋转',
    key: '可用左右方向键旋转',
    save: '下载模型',
    sheet: '透明三视图',
    notice: '欢迎使用模型和声音创作。请勿转载或打包分发模型、改模文件及样音，分享时请发本页链接。',
    terms: '二创协议',
  },
  en: {
    title: 'Starlight dress · 3D model',
    withVoice: 'Add voice samples',
    withModel: 'Preview with the model',
    voice: 'Voice samples',
    info: 'Mandarin · AI-generated',
    help: 'Enable 3D, then play a clip to see Kiallo speak.',
    names: ['First hello', 'A little surprise', 'A walk together'],
    play: 'Play',
    pause: 'Pause',
    download: 'Download',
    seek: 'Seek',
    error: 'Could not play this clip. Try again or download the MP3.',
    translations: [
      'Hi there! I’m Kiallo.',
      'Ta-da! Even my shoulders can move now!',
      'Come walk with me. Watch the hem of my skirt when I turn. It follows just a moment later.',
    ],
    still: 'Four views',
    zoom: ['Portrait', 'Full body'],
    sides: ['Front', 'Left', 'Back', 'Right'],
    previous: 'Turn left',
    next: 'Turn right',
    front: 'Face forward',
    rotate: 'Auto-rotate',
    stop: 'Stop rotation',
    load: 'Enable 3D',
    exit: 'Close 3D',
    cancel: 'Cancel',
    loading: 'Loading',
    prepare: 'Preparing model',
    failed: '3D unavailable. You can still switch views and play the clips.',
    retry: 'Retry',
    drag: 'Drag to rotate',
    key: 'Rotate with left and right arrow keys',
    save: 'Get the model',
    sheet: 'Three views',
    notice:
      'Use the model and voice in your creations. Please link to this page instead of redistributing the model, its modified files or the audio samples.',
    terms: 'Asset license',
  },
};

const paths = {
  left: 'M15 5l-7 7 7 7',
  right: 'M9 5l7 7-7 7',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  cube: 'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5M12 12v10',
  turn: 'M16 5l3 3-3 3M19 8H8a5 5 0 1 0 0 10h7a5 5 0 0 0 5-5',
  reset: 'M4 5v6h6M4 11a8 8 0 1 1 2 7',
  stop: 'M6 6h12v12H6Z',
};
function Icon({ name }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {name === 'play' || name === 'pause' ? (
        <path
          fill="currentColor"
          stroke="none"
          d={
            name === 'play'
              ? 'M6 3.8q0-1.6 1.5-.8l13 8q1.4 1 0 2l-13 8q-1.5.8-1.5-.8Z'
              : 'M5 4h5v16H5zm9 0h5v16h-5z'
          }
        />
      ) : (
        <path d={paths[name]} />
      )}
    </svg>
  );
}

function Avatar({ t, audio, stage }) {
  const [side, setSide] = useState(0),
    [zoom, setZoom] = useState(0),
    [state, setState] = useState('poster');
  const [progress, setProgress] = useState(0),
    [spin, setSpin] = useState(false);
  const canvas = useRef(null),
    drag = useRef(null),
    request = useRef(null);
  const live = state === 'live',
    loading = state === 'loading';
  const view = useRef({});
  view.current = { side, zoom };
  function close(status = 'poster') {
    request.current?.abort();
    stage.current = null;
    setState(status);
    setProgress(0);
    setSpin(false);
  }
  useEffect(() => () => request.current?.abort(), []);
  async function open() {
    const ctl = new AbortController();
    request.current = ctl;
    setState('loading');
    const fail = () => {
      if (!ctl.signal.aborted) close('failed');
    };
    try {
      const { createStage } = await import('./viewer');
      if (ctl.signal.aborted) return;
      const api = await createStage(canvas.current, model, audio.current, ctl.signal, setProgress, fail);
      if (ctl.signal.aborted) return;
      stage.current = api;
      api.angle(view.current.side * 90);
      api.zoom(!view.current.zoom);
      setState('live');
    } catch (err) {
      if (!ctl.signal.aborted) {
        console.warn('3D', err);
        fail();
      }
    }
  }
  function auto(value) {
    stage.current?.spin(value);
    setSpin(value);
  }
  function turn(step) {
    auto(false);
    if (stage.current) stage.current.turn(step * 30);
    else setSide((v) => (v + step + 4) % 4);
  }
  function start(e) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = e.clientX;
  }
  function move(e) {
    if (drag.current === null) return;
    const dx = drag.current - e.clientX;
    if (live && stage.current) {
      if (spin) auto(false);
      stage.current.turn((230 * dx) / e.currentTarget.clientWidth);
    } else if (Math.abs(dx) > 55) turn(Math.sign(dx));
    else return;
    drag.current = e.clientX;
  }
  const caption = t.title + ' · ' + t.zoom[zoom] + (live ? '' : ' · ' + t.sides[side]);
  return (
    <div className={live ? 'model-column has-live' : 'model-column'}>
      <div className={'turntable ' + (live ? 'is-live' : '')}>
        <div
          className={zoom ? 'model-surface show-full' : 'model-surface'}
          tabIndex="0"
          role="group"
          aria-label={caption + '. ' + t.key}
          onPointerDown={start}
          onPointerMove={move}
          onLostPointerCapture={() => (drag.current = null)}
          onKeyDown={(e) => {
            if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
              e.preventDefault();
              turn(e.key === 'ArrowLeft' ? -1 : 1);
            }
          }}
        >
          <img
            aria-hidden={live}
            className={zoom ? 'full' : 'bust'}
            src={base + (zoom ? 'full' : 'bust') + '-' + side * 12 + '.webp'}
            alt={caption}
            loading="lazy"
            draggable="false"
          />
          <canvas ref={canvas} aria-hidden="true" />
        </div>
        <div className="model-top">
          <div className="model-switch">
            {t.zoom.map((label, i) => (
              <button
                key={label}
                aria-pressed={zoom === i}
                onClick={() => {
                  setZoom(i);
                  stage.current?.zoom(!i);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <span className="model-caption">{live ? 'VRM 1.0' : t.sides[side]}</span>
        </div>
        {[-1, 1].map((v, i) => (
          <button
            key={v}
            className={'view-arrow ' + (i ? 'right' : 'left')}
            aria-label={i ? t.next : t.previous}
            onClick={() => turn(v)}
          >
            <Icon name={i ? 'right' : 'left'} />
          </button>
        ))}
        <div className="model-controls">
          {live ? (
            <>
              <button
                onClick={() => {
                  auto(false);
                  stage.current.front();
                }}
                title={t.front}
                aria-label={t.front}
              >
                <Icon name="reset" />
              </button>
              <button onClick={() => auto(!spin)} aria-pressed={spin}>
                <Icon name={spin ? 'stop' : 'turn'} />
                {spin ? t.stop : t.rotate}
              </button>
              <button onClick={() => close()}>{t.exit}</button>
            </>
          ) : loading ? (
            <>
              <span role="status">
                {progress === 100 ? t.prepare : t.loading + ' ' + progress + '%'}
              </span>
              <button onClick={() => close()}>{t.cancel}</button>
            </>
          ) : (
            <button className="load-model" onClick={open}>
              <Icon name="cube" />
              {state === 'failed' ? t.retry : t.load}
              <small>49 MB</small>
            </button>
          )}
        </div>
      </div>
      <div className="model-hint" role="status">
        {state === 'failed' ? t.failed : live ? t.drag : t.still + ' · ' + t.drag}
      </div>
    </div>
  );
}

function Voices({ t, audio, stage, paired }) {
  const [active, select] = useState(-1),
    [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false),
    [time, setTime] = useState(0);
  useEffect(() => {
    const el = audio.current;
    return () => el.pause();
  }, []);
  useEffect(() => {
    if (!playing) return;
    let frame;
    let last = -100;
    function sync(now = 0) {
      if (now - last >= 32) {
        setTime(audio.current.currentTime);
        last = now;
      }
      frame = requestAnimationFrame(sync);
    }
    sync();
    return () => cancelAnimationFrame(frame);
  }, [playing, audio]);
  function cue(i, pos) {
    const el = audio.current;
    const same = Number(el.dataset.clip) === i;
    if (same && pos === undefined && !el.paused) {
      el.pause();
      return;
    }
    setError(false);
    if (!same || el.error) {
      setPlaying(false);
      el.dataset.clip = i;
      el.src = base + samples[i].name + '.mp3';
      select(i);
      setTime(0);
    }
    if (pos !== undefined) {
      el.currentTime = pos;
      setTime(pos);
      if (same && el.paused) return;
    }
    el.play().catch((err) => {
      if (err.name !== 'AbortError' && Number(el.dataset.clip) === i) setError(true);
    });
  }
  function status(on) {
    setPlaying(on);
    stage.current?.refresh();
  }
  return (
    <div className="voice-samples">
      <small className="asset-number">06 / VOICE SAMPLES</small>
      <div className="voice-title">
        <h3>{t.voice}</h3>
        <span>{t.info}</span>
      </div>
      {paired && <p>{t.help}</p>}
      <audio
        ref={audio}
        preload="none"
        onPlaying={() => status(true)}
        onPause={() => status(false)}
        onEnded={() => {
          status(false);
          setTime(0);
        }}
        onError={() => {
          status(false);
          setError(true);
        }}
      />
      {samples.map(({ name, text, peaks, duration }, i) => {
        const isActive = active === i,
          on = isActive && playing;
        const at = isActive ? Math.min(time, duration) : 0;
        const label = t.names[i],
          download = t.download + ' ' + label + ' MP3';
        return (
          <div key={name} className={'voice-line' + (on ? ' is-playing' : '')}>
            <button
              className="voice-play"
              onClick={() => cue(i)}
              aria-label={(on ? t.pause : t.play) + ' · ' + label}
            >
              <Icon name={on ? 'pause' : 'play'} />
            </button>
            <div className="voice-body">
              <div className="voice-meta">
                <strong>{label}</strong>
                <span>
                  {on ? at.toFixed(1) + ' / ' : ''}
                  {duration.toFixed(1)} s
                </span>
              </div>
              <div className="voice-wave">
                <svg viewBox="0 0 256 36" preserveAspectRatio="none" aria-hidden="true">
                  {peaks.map((v, j) => (
                    <rect
                      key={j}
                      x={4 * j}
                      y={16.5 - v * 0.15}
                      width="2.5"
                      height={3 + v * 0.3}
                      rx="1.25"
                      fill={j / peaks.length < at / duration ? '#1785a3' : 'currentColor'}
                    />
                  ))}
                </svg>
                <input
                  type="range"
                  aria-label={t.seek + ' · ' + label}
                  min={0}
                  max={duration}
                  step=".01"
                  value={at}
                  onChange={(e) => cue(i, Number(e.target.value))}
                />
              </div>
              <p lang="zh-CN">{text}</p>
              {t.translations && <p>{t.translations[i]}</p>}
              {isActive && error && <p role="alert">{t.error}</p>}
            </div>
            <a
              download
              href={base + name + '.mp3'}
              className="sample-save"
              aria-label={download}
              title={download}
            >
              <Icon name="download" />
              <small>MP3</small>
            </a>
          </div>
        );
      })}
    </div>
  );
}

export default function Studio({ lang, filter }) {
  const [paired, setPaired] = useState(filter === 'all');
  const showModel = paired || filter === 'model';
  const t = text[lang],
    audio = useRef(null),
    stage = useRef(null);
  return (
    <div className="studio" id="studio">
      {!paired && (
        <button className="pair-preview" onClick={() => setPaired(true)}>
          {showModel ? t.withVoice : t.withModel} <span aria-hidden="true">＋</span>
        </button>
      )}
      <div className={paired ? 'studio-grid' : 'studio-grid solo'}>
        {showModel && (
          <article className="asset-card model-asset">
            <div className="asset-meta">
              <small>05 / STARLIGHT DRESS · VRM</small>
              <h3>{t.title}</h3>
            </div>
            <Avatar t={t} audio={audio} stage={stage} />
            <div className="studio-files">
              <a href={model} download>
                <Icon name="download" />
                <span>
                  {t.save}
                  <small>VRM 1.0 · A18.1 · 49 MB</small>
                </span>
              </a>
              <a href={base + 'kiallo-starlight.png'} download>
                <Icon name="download" />
                <span>
                  {t.sheet}
                  <small>PNG · 4800 × 3200</small>
                </span>
              </a>
            </div>
          </article>
        )}
        <article className="asset-card voice-asset" hidden={!paired && showModel}>
          <Voices t={t} audio={audio} stage={stage} paired={paired} />
        </article>
      </div>
      <p className="studio-terms">
        {t.notice} <a href="#license">{t.terms} ↘</a>
      </p>
    </div>
  );
}
