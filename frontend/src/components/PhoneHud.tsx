
import { onBackButtonPress } from '@tauri-apps/api/app';
import '@fontsource-variable/geist';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowUp, Camera, Crosshair, GraduationCap, MessageSquareText, Mic, Orbit, Pencil, PersonStanding, Play, Plus, Settings2, Square, Trash2, X } from 'lucide-react';
import { MAIN, type Chats } from '../lib/chats';
import { onNativePhone } from '../lib/phone';
import { allowPilot } from '../lib/pilot';
import { lessons, unlearn, type Lesson } from '../lib/teach';

/**
 * Giao diện Ultron VN cho điện thoại:
 * Đồng hồ số lớn + Lõi 3D holographic đỏ -> xanh cyan (khớp phong cách video TikTok)
 * + Log telemetry bên phải + Phụ đề trắng sắc nét.
 * Giữ nguyên 100% logic Pilot, thông báo, giọng nói, camera, chat và cài đặt.
 */
type Phase = 'idle' | 'listening' | 'thinking' | 'speaking';
type Line = { role: 'user' | 'ultron' | 'system'; text: string };
export type Sheet = 'chat' | 'activity' | 'pc';

const IDEAS = ['Lên kế hoạch hôm nay', 'Tin tức hôm nay có gì?', 'Giải thích điều mới'];

/** Nút Back của Android đóng lớp trên cùng (Cài đặt, bảng chat, camera) trước khi thoát app. */
export function useBack(open: boolean, closeTop: () => void) {
  const close = useRef(closeTop);
  close.current = closeTop;
  useEffect(() => {
    if (!open || !onNativePhone()) return;
    const listener = onBackButtonPress(() => close.current());
    return () => void listener.then((l) => l.unregister()).catch(() => undefined);
  }, [open]);
}

function greeting(name: string) {
  const h = new Date().getHours();
  const base = h < 12 ? 'Chào buổi sáng' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối';
  return name ? `${base}, ${name}` : `${base}. Hệ thống sẵn sàng.`;
}

const TEACH = 'Để tôi dạy bạn cách ';

export type PilotCard = 'old' | 'off' | 'ready';

/** Đồng hồ số lớn ở đỉnh màn hình (HH:MM:SS + ngày). */
function HoloClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const pad = (n: number) => String(n).padStart(2, '0');
  const time = `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  const date = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
  return (
    <div className="holo-clock" aria-hidden>
      <div className="holo-time">{time}</div>
      <div className="holo-date">{date} · VI-VN</div>
    </div>
  );
}

/**
 * Quả cầu 3D holographic kiểu TikTok:
 * - Lưới hạt 3D xoay + vòng quỹ đạo kép + hào quang lục giác
 * - Tự đổi màu mượt: ĐỎ (chờ / nghe) -> XANH CYAN (suy nghĩ / trả lời) kèm chữ U ở tâm
 */
function HoloCoreCanvas({ phase }: { phase: Phase }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef<Phase>(phase);
  phaseRef.current = phase;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let rotY = 0;
    let rotX = 0.28;
    let morph = 0; // 0 = red, 1 = cyan
    let pulse = 0;

    // Tạo các điểm phân bố đều trên mặt cầu (Fibonacci sphere)
    const count = 210;
    const pts: Array<{ x: number; y: number; z: number; s: number }> = [];
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < count; i++) {
      const y = 1 - (i / (count - 1)) * 2;
      const r = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = golden * i;
      pts.push({
        x: Math.cos(theta) * r,
        y,
        z: Math.sin(theta) * r,
        s: i % 7 === 0 ? 2.4 : 1.35,
      });
    }

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
    };
    resize();
    window.addEventListener('resize', resize);

    const drawHex = (cx: number, cy: number, radius: number, angle: number, color: string, alpha: number) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const px = Math.cos(a) * radius;
        const py = Math.sin(a) * radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    };

    const tick = () => {
      const w = canvas.width;
      const h = canvas.height;
      const cx = w / 2;
      const cy = h / 2;
      const R = Math.min(w, h) * 0.31;
      const cur = phaseRef.current;

      const targetMorph = cur === 'thinking' || cur === 'speaking' ? 1 : 0;
      morph += (targetMorph - morph) * 0.06;

      const speed = cur === 'thinking' ? 0.032 : cur === 'speaking' ? 0.022 : cur === 'listening' ? 0.018 : 0.008;
      rotY += speed;
      rotX = 0.25 + Math.sin(performance.now() * 0.0005) * 0.14;
      pulse += cur === 'idle' ? 0.03 : 0.09;

      // Blend đỏ (255, 42, 62) -> cyan (0, 229, 255)
      const cr = Math.round(255 * (1 - morph) + 0 * morph);
      const cg = Math.round(42 * (1 - morph) + 229 * morph);
      const cb = Math.round(62 * (1 - morph) + 255 * morph);
      const mainCol = `rgb(${cr}, ${cg}, ${cb})`;
      const glowCol = `rgba(${cr}, ${cg}, ${cb}, 0.45)`;

      ctx.clearRect(0, 0, w, h);

      // Hào quang nền lõi
      const breath = 1 + Math.sin(pulse) * (cur === 'speaking' ? 0.07 : cur === 'listening' ? 0.05 : 0.025);
      const grad = ctx.createRadialGradient(cx, cy, R * 0.08, cx, cy, R * 1.48 * breath);
      grad.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, 0.34)`);
      grad.addColorStop(0.55, `rgba(${cr}, ${cg}, ${cb}, 0.08)`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.48 * breath, 0, Math.PI * 2);
      ctx.fill();

      // Vòng quỹ đạo kép & lục giác xoay ngược chiều
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rotY * 0.55);
      ctx.strokeStyle = mainCol;
      ctx.globalAlpha = 0.38;
      ctx.lineWidth = Math.max(1.2, w * 0.003);
      ctx.setLineDash([Math.max(4, w * 0.012), Math.max(8, w * 0.022)]);
      ctx.beginPath();
      ctx.arc(0, 0, R * 1.32, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-rotY * 0.9);
      ctx.strokeStyle = mainCol;
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = Math.max(1.6, w * 0.0045);
      ctx.beginPath();
      ctx.arc(0, 0, R * 1.18, 0.2, Math.PI * 0.85);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, R * 1.18, Math.PI + 0.35, Math.PI * 1.9);
      ctx.stroke();
      ctx.restore();

      drawHex(cx, cy, R * 1.42, rotY * 0.3, mainCol, 0.16);
      drawHex(cx, cy, R * 1.14, -rotY * 0.45, mainCol, 0.22);

      // Chiếu 3D các hạt cầu
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      const projected: Array<{ x: number; y: number; z: number; s: number }> = [];
      for (const p of pts) {
        const x1 = p.x * cosY - p.z * sinY;
        const z1 = p.x * sinY + p.z * cosY;
        const y2 = p.y * cosX - z1 * sinX;
        const z2 = p.y * sinX + z1 * cosX;
        const scale = 2.6 / (2.6 - z2);
        projected.push({
          x: cx + x1 * R * breath * scale,
          y: cy + y2 * R * breath * scale,
          z: z2,
          s: p.s * scale * (w / 320),
        });
      }

      // Lưới kết nối giữa các hạt gần nhau
      ctx.strokeStyle = glowCol;
      ctx.lineWidth = Math.max(0.7, w * 0.0018);
      const maxDist = R * 0.46;
      const maxDistSq = maxDist * maxDist;
      for (let i = 0; i < projected.length; i += 2) {
        const a = projected[i];
        if (a.z < -0.2) continue;
        for (let j = i + 2; j < projected.length; j += 3) {
          const b = projected[j];
          if (b.z < -0.2) continue;
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dSq = dx * dx + dy * dy;
          if (dSq < maxDistSq) {
            ctx.globalAlpha = (1 - dSq / maxDistSq) * 0.28 * ((a.z + 1) * 0.5);
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      // Vẽ hạt theo chiều sâu
      projected.sort((a, b) => a.z - b.z);
      for (const p of projected) {
        const depthAlpha = Math.max(0.18, Math.min(1, (p.z + 1.15) * 0.52));
        ctx.fillStyle = p.z > 0.55 ? '#ffffff' : mainCol;
        ctx.globalAlpha = depthAlpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(0.8, p.s), 0, Math.PI * 2);
        ctx.fill();
      }

      // Chữ U holographic ở tâm khi đang suy nghĩ / nói
      if (morph > 0.15) {
        ctx.save();
        ctx.globalAlpha = morph * 0.92;
        ctx.font = `700 ${Math.round(R * 0.62)}px "Geist Variable", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#e6fcff';
        ctx.shadowColor = mainCol;
        ctx.shadowBlur = 18;
        ctx.fillText('U', cx, cy + R * 0.03);
        ctx.restore();
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={canvasRef} className="holo-canvas" aria-hidden />;
}

function Lessons({ onRun }: { onRun: (name: string) => void }) {
  const [list, setList] = useState<Lesson[]>([]);
  const load = () => void lessons().then(setList);
  useEffect(load, []);
  if (!list.length) return null;
  return (
    <div className="ph-lessons">
      <h3>Tác vụ bạn đã dạy</h3>
      {list.map((l) => (
        <details key={l.name}>
          <summary>{l.name}</summary>
          <ol>{l.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          <div className="ph-give">
            <button onClick={() => onRun(l.name)}><Play size={16} aria-hidden /> Chạy ngay</button>
            <button onClick={() => window.confirm(`Quên “${l.name}”?`) && void unlearn(l.name).then(load)}><Trash2 size={16} aria-hidden /> Xóa</button>
          </div>
        </details>
      ))}
    </div>
  );
}

/** Chọn, tạo, đổi tên và xóa cuộc trò chuyện đã lưu. */
export function ChatBar(p: {
  linked: boolean;
  chats: Chats;
  onChat: (id: string) => void;
  onNewChat: () => void;
  onRenameChat: (id: string, title: string) => void;
  onDeleteChat: (id: string) => void;
}) {
  const { open, list } = p.chats;
  const title = list.find((c) => c.id === open)?.title || 'Cuộc trò chuyện mới';
  const rename = () => {
    const name = window.prompt('Đặt tên đoạn chat', title);
    if (name?.trim()) p.onRenameChat(open, name);
  };
  const remove = () => {
    const pc = open === MAIN && p.linked ? ' Bản sao trên PC vẫn được giữ.' : '';
    if (window.confirm(`Xóa “${title}”? Không thể hoàn tác.${pc}`)) p.onDeleteChat(open);
  };
  return (
    <div className="ph-chats">
      <select value={open} onChange={(e) => p.onChat(e.target.value)} aria-label="Các đoạn chat đã lưu">
        {list.map((c) => <option key={c.id} value={c.id}>{c.title || 'Cuộc trò chuyện mới'}</option>)}
      </select>
      <button className="ph-ico" onClick={rename} aria-label="Đổi tên đoạn chat"><Pencil size={20} /></button>
      <button className="ph-ico" onClick={remove} aria-label="Xóa đoạn chat"><Trash2 size={20} /></button>
      <button className="ph-ico" onClick={p.onNewChat} aria-label="Đoạn chat mới"><Plus size={22} /></button>
    </div>
  );
}

export function PhoneHud(p: Parameters<typeof ChatBar>[0] & {
  phase: Phase;
  local: boolean;
  log: Line[];
  heard: string;
  callMe: string;
  look: 'orb' | 'humanoid';
  waking: boolean;
  update: boolean;
  vision: boolean;
  pilot: boolean;
  confirm: boolean;
  onPilot: () => void;
  draft: string;
  orb: ReactNode;
  activity: ReactNode;
  pc: ReactNode;
  sheet: Sheet | null;
  onSheet: (s: Sheet | null) => void;
  onLook: () => void;
  onVision: () => void;
  onSettings: () => void;
  onCore: () => void;
  onDraft: (s: string) => void;
  onAsk: (s: string) => void;
}) {
  const { phase, log } = p;
  const native = onNativePhone();
  const chatRef = useRef<HTMLDivElement>(null);
  const [talked, setTalked] = useState(false);
  useEffect(() => {
    if (phase === 'thinking' || phase === 'speaking') setTalked(true);
  }, [phase]);
  useEffect(() => {
    if (p.sheet === 'chat') chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight });
  }, [p.sheet, log]);

  const last = log[log.length - 1];
  const reply = [...log].reverse().find((l) => l.role === 'ultron' && l.text)?.text ?? '';
  const asked = [...log].reverse().find((l) => l.role === 'user')?.text ?? '';
  const waiting = phase === 'thinking' && !(last?.role === 'ultron' && last.text);
  const head = p.heard || (waiting ? asked : talked && reply ? reply : p.vision ? '' : greeting(p.callMe));
  const size = head.length < 70 ? 'l' : head.length < 190 ? 'm' : 's';
  const state = {
    idle: 'CHẠM LÕI ĐỂ NÓI',
    listening: 'ĐANG LẮNG NGHE…',
    thinking: p.local ? 'ĐANG XỬ LÝ TRÊN MÁY…' : 'ĐANG SUY NGHĨ…',
    speaking: 'ĐANG TRẢ LỜI…',
  }[phase];
  const busy = phase === 'thinking' || phase === 'speaking';
  const isCyan = busy;
  const typed = !!p.draft.trim();
  const note = last?.role === 'system' ? last.text : p.waking ? 'Đang tải mô hình Humanoid (cần kết nối mạng).' : '';
  const modeCode = { idle: 'STANDBY', listening: 'LISTEN', thinking: 'EXEC', speaking: 'SPEAK' }[phase];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!typed) return;
    p.onAsk(p.draft.trim());
    p.onDraft('');
    (document.activeElement as HTMLElement | null)?.blur();
  };

  return (
    <div className={`ph ${isCyan ? 'ph-cyan' : 'ph-red'} ${p.vision ? 'ph-seeing' : ''}`}>
      <style>{CSS}</style>
      <div className="ph-aura" aria-hidden />
      <div className="holo-scan" aria-hidden />
      <div className="holo-corner tl" aria-hidden />
      <div className="holo-corner tr" aria-hidden />
      <div className="holo-corner bl" aria-hidden />
      <div className="holo-corner br" aria-hidden />

      <header className="ph-top">
        <div className="ph-id">
          <b>ULTRON VN</b>
          <span className={p.linked ? 'on' : ''}>{p.linked ? 'Đã kết nối PC' : native ? 'Chế độ độc lập' : 'Chưa kết nối'}</span>
        </div>
        {native && (
          <button className="ph-ico" onClick={p.onLook} aria-label={p.look === 'orb' ? 'Chuyển sang Humanoid' : 'Chuyển sang quả cầu'}>
            {p.look === 'orb' ? <PersonStanding size={22} /> : <Orbit size={22} />}
          </button>
        )}
        <button className="ph-ico" onClick={() => p.onSheet('chat')} aria-label="Trò chuyện và hoạt động">
          <MessageSquareText size={22} />
        </button>
        <button className={`ph-ico ${p.update ? 'ph-dot' : ''}`} onClick={p.onSettings} aria-label={p.update ? 'Cài đặt (có bản cập nhật)' : 'Cài đặt'}>
          <Settings2 size={22} />
        </button>
      </header>

      {!p.vision && <HoloClock />}

      {!p.vision && (
        <div className="holo-tel left" aria-hidden>
          <span>SYS.CORE: OK</span>
          <span>MODE: {modeCode}</span>
          <span>PILOT: {p.pilot ? 'ARMED' : 'READY'}</span>
        </div>
      )}
      {!p.vision && (
        <div className="holo-tel right" aria-hidden>
          <span>LINK: {p.linked ? 'PC' : 'LOCAL'}</span>
          <span>LANG: VI-VN</span>
          <span>LOG: {log.length}</span>
        </div>
      )}

      <button className="ph-core" onClick={p.onCore} aria-label={phase === 'idle' ? 'Bắt đầu nói' : phase === 'listening' ? 'Dừng nghe' : 'Ngắt lời'}>
        {p.look === 'orb' ? (
          <>
            <HoloCoreCanvas phase={phase} />
            <div className="holo-orb-hidden" aria-hidden>{p.orb}</div>
          </>
        ) : (
          p.orb
        )}
      </button>

      {(head || note) && (
        <section className="ph-say" aria-live="polite">
          <p className="ph-state">{state}</p>
          {head && <p className={`ph-head ph-${size} ${waiting ? 'ph-wait' : ''}`}>{head}</p>}
          {note && <p className="ph-note" role="status">{note}</p>}
        </section>
      )}

      {p.confirm && !p.vision && (
        <div className="ph-confirm">
          <button className="on" onClick={() => p.onAsk('Send it')}>Gửi đi</button>
          <button onClick={() => p.onAsk('Don’t send')}>Không gửi</button>
        </div>
      )}

      {!talked && !p.vision && (
        <div className="ph-ideas">
          <button onClick={p.onVision}><Camera size={16} aria-hidden /> Hỏi thứ đang thấy</button>
          {native && <button onClick={p.onPilot}><Crosshair size={16} aria-hidden /> Pilot: Điều khiển máy</button>}
          {native && <button onClick={() => (p.onDraft(TEACH), document.getElementById('ph-input')?.focus())}><GraduationCap size={16} aria-hidden /> Dạy tôi tác vụ</button>}
          {IDEAS.map((i) => <button key={i} onClick={() => p.onAsk(i)}>{i}</button>)}
        </div>
      )}

      <form className={`ph-dock ph-dock-${phase}`} onSubmit={submit}>
        <button type="button" className={`ph-ico ${p.vision ? 'on' : ''}`} onClick={p.onVision} aria-pressed={p.vision} aria-label={p.vision ? 'Đóng camera' : 'Mở camera'}>
          <Camera size={22} />
        </button>
        {native && (
          <button type="button" className={`ph-ico ${p.pilot ? 'on' : ''}`} onClick={p.onPilot} aria-pressed={p.pilot} aria-label={p.pilot ? 'Tắt Pilot' : 'Bật Pilot'}>
            <Crosshair size={22} />
          </button>
        )}
        <label className="sr-only" htmlFor="ph-input">Nhắn Ultron</label>
        <input id="ph-input" value={p.draft} onChange={(e) => p.onDraft(e.target.value)} placeholder={p.pilot ? 'Tôi cần làm gì?' : p.vision ? 'Hỏi về ảnh này…' : 'Hỏi Ultron…'} autoComplete="off" enterKeyHint="send" />
        {typed ? (
          <button type="submit" className="ph-go" aria-label="Gửi"><ArrowUp size={24} /></button>
        ) : (
          <button type="button" className="ph-go" onClick={p.onCore} aria-label={busy ? 'Dừng' : phase === 'listening' ? 'Dừng nghe' : 'Nói'}>
            {busy ? <Square size={18} fill="currentColor" /> : phase === 'listening' ? <span className="ph-bars" aria-hidden><i /><i /><i /><i /></span> : <Mic size={24} />}
          </button>
        )}
      </form>

      {p.sheet && (
        <div className="ph-scrim" onClick={() => p.onSheet(null)}>
          <section className="ph-sheet" role="dialog" aria-label="Trò chuyện và hoạt động" onClick={(e) => e.stopPropagation()}>
            <header>
              <div className="ph-tabs" role="tablist">
                {(['chat', 'activity', 'pc'] as const).map((t) => (
                  <button key={t} role="tab" aria-selected={p.sheet === t} onClick={() => p.onSheet(t)}>
                    {{ chat: 'Trò chuyện', activity: 'Hoạt động', pc: 'PC của tôi' }[t]}
                  </button>
                ))}
              </div>
              <button className="ph-ico" onClick={() => p.onSheet(null)} aria-label="Đóng"><X size={22} /></button>
            </header>
            {p.sheet === 'chat' && <ChatBar {...p} />}
            <div className="ph-body" ref={chatRef} role="tabpanel">
              {p.sheet === 'chat' &&
                (log.length ? (
                  log.map((l, i) => <p key={i} className={`ph-msg ph-${l.role}`}>{l.text || '···'}</p>)
                ) : (
                  <p className="ph-empty">Lịch sử trò chuyện với Ultron sẽ hiện ở đây.</p>
   
