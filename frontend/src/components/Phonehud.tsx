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


/** Dịch các bước hoạt động của Pilot / hệ thống sang tiếng Việt. */
function translateStepToVi(raw: string): string {
  if (!raw) return '';
  let s = raw.trim();
  const pairs: Array<[RegExp, string]> = [
    [/^opening\s+/i, 'Đang mở '],
    [/^open\s+/i, 'Mở '],
    [/^tapping\s+/i, 'Đang chạm '],
    [/^tap\s+/i, 'Chạm '],
    [/^clicking\s+/i, 'Đang bấm '],
    [/^click\s+/i, 'Bấm '],
    [/^typing\s+/i, 'Đang nhập '],
    [/^type\s+/i, 'Nhập '],
    [/^scrolling\s+down/i, 'Đang cuộn xuống'],
    [/^scrolling\s+up/i, 'Đang cuộn lên'],
    [/^scrolling\s+/i, 'Đang cuộn '],
    [/^swiping\s+/i, 'Đang vuốt '],
    [/^reading\s+(the\s+)?screen/i, 'Đang đọc màn hình'],
    [/^looking\s+at\s+(the\s+)?screen/i, 'Đang xem màn hình'],
    [/^searching\s+for\s+/i, 'Đang tìm kiếm '],
    [/^searching\s+/i, 'Đang tìm kiếm '],
    [/^checking\s+/i, 'Đang kiểm tra '],
    [/^thinking\b/i, 'Đang suy nghĩ'],
    [/^loading\b/i, 'Đang tải'],
    [/^waiting\b/i, 'Đang chờ'],
    [/^connecting\b/i, 'Đang kết nối'],
    [/^sending\b/i, 'Đang gửi'],
    [/^sent\b/i, 'Đã gửi xong'],
    [/^stopped\b/i, 'Đã dừng lại'],
    [/^stopping\b/i, 'Đang dừng lại'],
    [/^cancelled\b|^canceled\b/i, 'Đã hủy thao tác'],
    [/^done\b|^completed\b/i, 'Đã hoàn thành'],
    [/^failed\b/i, 'Thực hiện thất bại'],
    [/^error\b/i, 'Gặp lỗi'],
    [/^going\s+back/i, 'Quay lại màn hình trước'],
    [/^pressing\s+home/i, 'Về màn hình chính'],
    [/^pressing\s+enter/i, 'Bấm Enter'],
    [/^setting\s+alarm/i, 'Đang đặt báo thức'],
    [/^setting\s+timer/i, 'Đang đặt hẹn giờ'],
    [/^turning\s+on\s+/i, 'Đang bật '],
    [/^turning\s+off\s+/i, 'Đang tắt '],
    [/^pilot\s+is\s+off/i, 'Pilot đang tắt'],
    [/^pilot\s+ready/i, 'Pilot đã sẵn sàng'],
    [/^allow\s+ultron\s+pilot/i, 'Cần cấp quyền Ultron Pilot trong Trợ năng'],
    [/^cannot\s+see\s+this\s+screen/i, 'Android đang ẩn màn hình bảo mật này'],
    [/^no\s+internet/i, 'Không có kết nối mạng'],
  ];
  for (const [re, rep] of pairs) {
    s = s.replace(re, rep);
  }
  return s;
}

/**
 * Dynamic Island kiểu iPhone / Meizu (video 3314.mp4):
 * - Thu gọn thành viên thuốc đen bóng khi chờ
 * - Tự bung mượt ra hiển thị các bước Ultron / Pilot đang làm (100% tiếng Việt)
 */
function DynamicIsland({
  phase,
  pilot,
  local,
  stepText,
}: {
  phase: Phase;
  pilot: boolean;
  local: boolean;
  stepText: string;
}) {
  const expanded = phase !== 'idle' || pilot || !!stepText;
  const isCyan = phase === 'thinking' || phase === 'speaking' || pilot;
  const title = pilot
    ? 'Pilot đang thao tác'
    : phase === 'listening'
      ? 'Đang lắng nghe…'
      : phase === 'thinking'
        ? local
          ? 'Đang xử lý trên máy…'
          : 'Đang suy nghĩ…'
        : phase === 'speaking'
          ? 'Đang trả lời…'
          : stepText
            ? 'Trạng thái hệ thống'
            : 'ULTRON VN';

  const body =
    translateStepToVi(stepText) ||
    (pilot
      ? 'Đang đọc màn hình để thao tác…'
      : phase === 'listening'
        ? 'Hãy nói lệnh bằng tiếng Việt'
        : phase === 'thinking'
          ? 'Đang phân tích và chuẩn bị bước tiếp theo…'
          : phase === 'speaking'
            ? 'Đang đọc câu trả lời…'
            : '');

  return (
    <div
      className={`di-wrap ${expanded ? 'di-open' : ''} ${isCyan ? 'di-cyan' : 'di-red'}`}
      role="status"
      aria-live="polite"
    >
      <div className="di-pill">
        <span className="di-dot" aria-hidden />
        {expanded ? (
          <div className="di-content">
            <div className="di-top">
              <b>{title}</b>
              <span className="di-eq" aria-hidden><i /><i /><i /><i /></span>
            </div>
            {body && <p className="di-step">{body}</p>}
            <span className="di-bar" aria-hidden><i /></span>
          </div>
        ) : (
          <span className="di-idle-lbl">ULTRON VN</span>
        )}
      </div>
    </div>
  );
}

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

      {!p.vision && (
        <DynamicIsland
          phase={phase}
          pilot={p.pilot}
          local={p.local}
          stepText={note || (waiting ? 'Đang xử lý yêu cầu…' : '')}
        />
      )}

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

      {head && (
        <section className="ph-say" aria-live="polite">
          <p className="ph-state">{state}</p>
          <p className={`ph-head ph-${size} ${waiting ? 'ph-wait' : ''}`}>{head}</p>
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
                ))}
              {p.sheet === 'activity' && p.activity}
              {p.sheet === 'pc' && p.pc}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export function PilotAbout({ state, onRun }: { state: PilotCard; onRun: (task: string) => void }) {
  if (state === 'old') return <p>Pilot cần Android 11 trở lên.</p>;
  if (state === 'off')
    return (
      <div className="ph-about">
        <p>Để dùng Pilot, cấp quyền một lần: vào Cài đặt Trợ năng của Android → mở <b>Ultron Pilot</b> và bật lên, rồi quay lại đây.</p>
        <p>Nếu đã bật mà vẫn báo lỗi: hãy tắt rồi bật lại.</p>
        <p>Nếu bị làm mờ: vào Thông tin ứng dụng Ultron → dấu 3 chấm → chọn “Cho phép cài đặt bị hạn chế”.</p>
      </div>
    );
  return (
    <div className="ph-about">
      <p>Pilot đọc chữ trên màn hình và thao tác giúp bạn. Luôn hỏi trước khi gửi, mua hoặc xóa; không bao giờ nhập mật khẩu và tránh app ngân hàng. Bấm STOP để dừng ngay.</p>
      <Lessons onRun={onRun} />
    </div>
  );
}

export function PilotButton({ state, onStart }: { state: PilotCard; onStart: () => void }) {
  if (state === 'old') return null;
  return state === 'off' ? (
    <button className="ph-start" onClick={() => void allowPilot()}>Mở cài đặt Android</button>
  ) : (
    <button className="ph-start" onClick={onStart}>Bật Pilot</button>
  );
}

const CSS = `
.jv-phone{--text:#f0f6ff;--muted:#9fb0c8;--glass:rgba(8,14,24,.72);--edge:rgba(255,255,255,.14);--warm:#ff5268;--holo:#ff2a3e;--holo-glow:rgba(255,42,62,.35);--spring:cubic-bezier(.2,.9,.25,1.15);
  background:#020408;font-family:"Geist Variable",Roboto,system-ui,sans-serif;-webkit-tap-highlight-color:transparent}
.jv-phone .jv-splash .jv-brand{font:300 30px/1 "Geist Variable",sans-serif;letter-spacing:.34em;margin-right:-.34em}
.jv-phone .jv-splash .jv-sub{font-family:"Geist Variable",sans-serif}
.jv-phone button:active{opacity:.65}
.jv-phone .jv-grid{display:none}
.ph{position:absolute;inset:0;z-index:1;display:flex;flex-direction:column;
  background:radial-gradient(circle at 50% 42%,#0b1020 0%,#03060c 58%,#010204 100%);
  padding:max(env(safe-area-inset-top),36px) 0 max(env(safe-area-inset-bottom),20px);overflow:hidden}
.ph.ph-cyan{--holo:#00e5ff;--holo-glow:rgba(0,229,255,.35);--warm:#38bdf8}
.ph>*{position:relative}

/* Scanlines & góc khung HUD giống màn hình sci-fi */
.holo-scan{position:absolute!important;inset:0;pointer-events:none;z-index:0;opacity:.16;
  background:repeating-linear-gradient(0deg,rgba(255,255,255,.04) 0px,rgba(255,255,255,.04) 1px,transparent 1px,transparent 3px)}
.holo-corner{position:absolute!important;width:22px;height:22px;pointer-events:none;z-index:2;border-color:var(--holo);opacity:.55;transition:border-color .45s}
.holo-corner.tl{top:max(env(safe-area-inset-top),34px);left:12px;border-top:2px solid;border-left:2px solid}
.holo-corner.tr{top:max(env(safe-area-inset-top),34px);right:12px;border-top:2px solid;border-right:2px solid}
.holo-corner.bl{bottom:max(env(safe-area-inset-bottom),16px);left:12px;border-bottom:2px solid;border-left:2px solid}
.holo-corner.br{bottom:max(env(safe-area-inset-bottom),16px);right:12px;border-bottom:2px solid;border-right:2px solid}

.ph-aura{position:absolute!important;inset:0;z-index:0;pointer-events:none;overflow:hidden;transition:opacity .6s;opacity:.5}
.ph-aura::before{content:"";position:absolute;width:120vw;height:55vh;left:-10vw;top:18vh;border-radius:50%;
  background:radial-gradient(closest-side,var(--holo-glow),transparent);transition:background .5s}

.ph-top{display:flex;align-items:center;gap:6px;padding:6px 14px 4px 20px;z-index:3}
.ph-id{flex:1;min-width:0}
.ph-id b{display:block;font-weight:600;font-size:14px;letter-spacing:.28em;color:var(--text)}
.ph-id span{display:flex;align-items:center;gap:6px;margin-top:2px;font-size:11px;color:var(--muted);letter-spacing:.04em}
.ph-id span::before{content:"";width:6px;height:6px;border-radius:50%;border:1.5px solid var(--muted)}
.ph-id span.on::before{border-color:#4be08a;background:#4be08a;box-shadow:0 0 8px #4be08a}
.ph-ico{flex:none;display:grid;place-items:center;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;color:var(--text);transition:background .2s,opacity .12s}
.ph-ico.on{background:var(--holo);color:#02060c}
.ph-dot{position:relative}.ph-dot::after{content:"";position:absolute;top:9px;right:9px;width:8px;height:8px;border-radius:50%;background:var(--holo);box-shadow:0 0 0 2px #020408}

/* Đồng hồ số lớn trên đỉnh */
.holo-clock{text-align:center;margin:2px 0 0;z-index:2;pointer-events:none}
.holo-time{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:clamp(34px,10vw,52px);font-weight:700;letter-spacing:.12em;line-height:1.05;
  color:#f8fbff;text-shadow:0 0 18px var(--holo-glow)}
.holo-date{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;letter-spacing:.24em;color:var(--holo);opacity:.85;margin-top:2px;transition:color .45s}

/* Telemetry mờ 2 bên */
.holo-tel{position:absolute!important;top:24%;display:flex;flex-direction:column;gap:4px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;
  font-size:9px;letter-spacing:.14em;color:var(--holo);opacity:.5;pointer-events:none;z-index:2;transition:color .45s}
.holo-tel.left{left:16px;text-align:left}
.holo-tel.right{right:16px;text-align:right}

/* Lõi 3D */
.ph-core{align-self:center;flex:0 1 auto;position:relative;display:block;width:min(94vw,46dvh);aspect-ratio:1;min-height:0;margin:auto 0 0;padding:0;border:0;background:none;border-radius:50%;z-index:2}
.holo-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none}
.holo-orb-hidden{position:absolute;inset:0;opacity:0;pointer-events:none;overflow:hidden}
.ph-core .jv-canvas{position:absolute;inset:0;width:100%;height:100%}
.jv-look-humanoid .ph-core{opacity:1;flex:1 1 auto;height:0}
.jv-look-humanoid .ph::after{content:"";position:absolute;inset:auto 0 0;height:52%;z-index:1;background:linear-gradient(transparent,rgba(2,4,8,.92) 62%);pointer-events:none}

/* Phụ đề trắng sắc nét */
.ph-say{flex:0 1 auto;min-height:0;display:flex;flex-direction:column;align-items:center;padding:4px 22px 14px;margin-bottom:auto;text-align:center;z-index:3}
.jv-look-humanoid .ph-say{margin-bottom:0}
.ph-state{margin:0 0 6px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;letter-spacing:.22em;color:var(--holo);transition:color .4s}
.ph-head{margin:0;max-width:34ch;min-height:0;overflow-y:auto;overflow-wrap:anywhere;text-wrap:balance;font-weight:400;letter-spacing:-.01em;color:#ffffff;
  text-shadow:0 2px 14px rgba(0,0,0,.95);scrollbar-width:none;animation:ph-up .4s var(--spring)}
.ph-l{font-size:24px;line-height:1.28}.ph-m{font-size:19px;line-height:1.35}.ph-s{max-height:26dvh;font-size:16px;line-height:1.45;text-wrap:pretty}
.ph-wait{background:linear-gradient(100deg,rgba(255,255,255,.55) 35%,#fff 50%,rgba(255,255,255,.55) 65%) 0/260% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:ph-shine 1.6s linear infinite}
@keyframes ph-shine{from{background-position:130% 0}to{background-position:-30% 0}}
@keyframes ph-up{from{opacity:0;transform:translateY(10px)}}
.ph-note{margin:10px 0 0;padding:8px 14px;border-radius:14px;border:1px solid var(--edge);background:var(--glass);font-size:13px;line-height:1.4;color:var(--text)}

.ph-core:has(~.ph-confirm){width:min(88vw,34dvh)}
@media (max-height:700px){.ph-core:has(~.ph-confirm){width:22dvh}}
.ph-confirm{flex:none;display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:0 16px 12px;z-index:3}
.ph-confirm button{height:50px;border:1px solid var(--edge);border-radius:26px;background:var(--glass);color:var(--text);font:500 15px "Geist Variable",sans-serif}
.ph-confirm .on{border:0;color:#02060c;background:var(--holo)}

.ph-ideas{flex:none;display:flex;gap:8px;overflow-x:auto;padding:0 16px 12px;scrollbar-width:none;scroll-snap-type:x proximity;scroll-padding:16px;z-index:3}
.ph-ideas button,.pv-asks button{flex:none;display:inline-flex;align-items:center;gap:7px;height:40px;padding:0 15px;border:1px solid var(--edge);border-radius:20px;background:var(--glass);color:var(--text);font:400 13px "Geist Variable",sans-serif;scroll-snap-align:start}

.ph-dock{flex:none;display:flex;align-items:center;gap:4px;margin:0 14px 4px;padding:6px;border-radius:32px;background:var(--glass);backdrop-filter:blur(18px) saturate(1.4);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.15),inset 0 0 0 1px color-mix(in srgb,var(--holo) 38%,transparent),0 10px 32px rgba(0,0,0,.6);z-index:3}
.ph-dock input{flex:1;min-width:0;height:48px;padding:0 8px;border:0;background:none;color:var(--text);font:400 16px "Geist Variable",sans-serif}
.ph-dock input:focus-visible{outline:none!important}
.ph-dock:focus-within{box-shadow:inset 0 0 0 1.5px var(--holo),0 10px 32px rgba(0,0,0,.6)}
.ph-dock input::placeholder{color:var(--muted);opacity:1}
.ph-go{flex:none;display:grid;place-items:center;width:50px;height:50px;padding:0;border:0;border-radius:50%;color:#fff;
  background:linear-gradient(145deg,var(--holo),color-mix(in srgb,var(--holo) 60%,#000));box-shadow:0 0 16px var(--holo-glow);transition:border-radius .3s var(--spring),background .4s}
.ph-dock-thinking .ph-go,.ph-dock-speaking .ph-go{border-radius:16px;color:#02060c}
.ph-bars{display:flex;align-items:center;gap:4px;height:20px}
.ph-bars i{width:3.5px;height:100%;border-radius:2px;background:#fff;transform:scaleY(.3);animation:ph-bar .75s ease-in-out infinite alternate}
.ph-bars i:nth-child(2){animation-delay:-.5s}.ph-bars i:nth-child(3){animation-delay:-.2s}.ph-bars i:nth-child(4){animation-delay:-.7s}
@keyframes ph-bar{to{transform:scaleY(1)}}

/* Sheet & Drawer */
.ph-scrim{position:absolute!important;inset:0;z-index:8;display:flex;align-items:flex-end;background:rgba(0,0,0,.68);animation:jv-fade .2s}
.ph-sheet{display:flex;flex-direction:column;width:100%;height:78dvh;border-radius:28px 28px 0 0;background:#0a101b;border-top:1px solid var(--edge);animation:ph-rise .38s cubic-bezier(.2,.9,.25,1)}
@keyframes ph-rise{from{transform:translateY(100%)}}
.ph-sheet>header{display:flex;align-items:center;justify-content:space-between;padding:12px 12px 8px 16px}
.ph-tabs{display:flex;padding:4px;border-radius:26px;background:rgba(255,255,255,.07)}
.ph-tabs button{min-height:42px;padding:0 15px;border:0;border-radius:22px;background:none;color:var(--muted);font:500 14px "Geist Variable",sans-serif;transition:background .2s,color .2s}
.ph-tabs button[aria-selected=true],.ph-tabs button[aria-pressed=true]{background:var(--text);color:#040812}
.ph-chats{flex:none;display:flex;align-items:center;gap:4px;padding:0 12px 8px 18px}
.ph-chats select{flex:1;min-width:0;height:44px;padding:0 12px;border:1px solid var(--edge);border-radius:14px;background:#0f1728;color:var(--text);font:400 15px "Geist Variable",sans-serif;text-overflow:ellipsis}
.ph-body{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;display:flex;flex-direction:column;gap:10px;padding:8px 18px max(env(safe-area-inset-bottom),24px)}
.ph-msg{flex:none;margin:0;max-width:86%;font-size:15px;line-height:1.5;overflow-wrap:anywhere}
.ph-msg.ph-user{align-self:flex-end;padding:10px 15px;border-radius:20px 20px 6px 20px;background:color-mix(in srgb,var(--holo) 24%,#0d1524)}
.ph-msg.ph-ultron{align-self:flex-start;padding:4px 0}
.ph-msg.ph-system{align-self:center;text-align:center;font-size:13px;color:var(--muted)}
.ph-about{display:flex;flex-direction:column;gap:8px;width:100%}
.ph-give{display:flex;gap:8px;padding:0 16px}
.ph-give button{flex:1;height:44px;border:1px solid var(--edge);border-radius:22px;background:var(--glass);color:var(--text);font:500 14px "Geist Variable",sans-serif}
.ph-start{flex:none;height:52px;margin:0 16px;border:0;border-radius:26px;background:var(--text);color:#040812;font:600 16px "Geist Variable",sans-serif}
.ph-lessons{padding:0 16px}.ph-lessons h3{margin:6px 0;font:500 16px "Geist Variable",sans-serif}
.ph-lessons summary{min-height:46px;display:flex;align-items:center;font-size:15px;overflow-wrap:anywhere}.ph-lessons summary::after{content:"+";margin-left:auto;padding-left:12px;font-size:20px;color:var(--muted)}.ph-lessons details[open]>summary::after{content:"–"}
.ph-lessons ol{list-style:decimal;margin:0 0 12px;padding-left:22px;font-size:14px;line-height:1.6;color:var(--muted)}.ph-lessons .ph-give{padding:0 0 12px}.ph-lessons .ph-give button{display:inline-flex;align-items:center;justify-content:center;gap:8px}
.ph-empty{margin:auto;max-width:28ch;text-align:center;font-size:15px;line-height:1.5;color:var(--muted)}
.ph-body .jv-feed{max-height:none;gap:14px}
.ph-body .jv-feed b,.ph-body .jv-feed time,.ph-body .jv-meter span,.ph-body .jv-meter b,.ph-body dt{font-family:"Geist Variable",sans-serif;font-size:14px;letter-spacing:0;text-transform:none}
.ph-body .jv-feed b{color:var(--text)}.ph-body .jv-feed span{font-size:14px}
.ph-body .jv-meters{grid-template-columns:1fr;gap:16px}
.ph-body dl{display:grid;grid-template-columns:auto 1fr;gap:10px;margin:10px 0 0;font-size:15px}
.ph-body dt{color:var(--muted)}.ph-body dd{margin:0;text-align:right;overflow-wrap:anywhere}

.ph-seeing .ph-core,.ph-seeing .ph-aura,.ph-seeing .ph-top,.ph-seeing .holo-scan,.ph-seeing .holo-corner,.ph-seeing .holo-tel,.ph-seeing .holo-clock{display:none}
.ph-seeing{pointer-events:none;justify-content:flex-end;background:none}.ph-seeing>*{pointer-events:auto}
.ph-seeing .ph-say{margin:0 14px 72px;padding:14px 18px;border-radius:22px;background:rgba(4,8,16,.8);text-align:left;align-items:flex-start}
.ph-seeing .ph-head{max-width:none;font-size:17px;line-height:1.4;max-height:28dvh;text-wrap:pretty}
.ph-seeing .ph-note{margin:0;padding:0;background:none}

.jv-phone .jv-drawer{width:100%;border:0;background:#060a14;gap:20px;padding:max(env(safe-area-inset-top),36px) 20px max(env(safe-area-inset-bottom),28px)}
.jv-phone .jv-drawer h2{font:400 26px/1 "Geist Variable",sans-serif;letter-spacing:-.02em;text-transform:none;color:var(--text)}
.jv-phone .jv-drawer label,.jv-phone .jv-drawer fieldset{font-size:15px}
.jv-phone .jv-drawer legend{font-size:17px;font-weight:500;color:var(--text);margin-bottom:10px}
.jv-phone .jv-drawer select,.jv-phone .jv-drawer label>input:not([type]),.jv-phone .jv-drawer label>input[type=password]{width:100%;min-width:0;height:50px;padding:0 14px;border:1px solid var(--edge);border-radius:14px;background:#0f1728;color:var(--text);font:400 15px "Geist Variable",sans-serif}
.jv-phone .jv-drawer .jv-icon{width:46px;height:46px;border-radius:50%;border:0;background:rgba(255,255,255,.08)}
.jv-phone .jv-drawer .jv-reset{height:50px;border-radius:25px;border-color:var(--edge);color:var(--text);font:500 15px "Geist Variable",sans-serif}
.jv-phone .pl-mode button{flex:1}
.jv-phone [role=switch]{appearance:none;flex:none;position:relative;width:54px;height:30px;margin:0;border-radius:15px;background:rgba(255,255,255,.16);transition:background .2s}
.jv-phone [role=switch]::before{content:"";position:absolute;inset:-8px}
.jv-phone [role=switch]::after{content:"";position:absolute;left:4px;top:4px;width:22px;height:22px;border-radius:50%;background:var(--text);transition:transform .2s}
.jv-phone [role=switch]:checked{background:var(--acc)}.jv-phone [role=switch]:checked::after{transform:translateX(24px)}
.jv-phone .jv-drawer .jv-go{display:flex;align-items:center;justify-content:center;gap:10px}
.jv-phone .jv-drawer details{display:flex;flex-direction:column;gap:14px;border-top:1px solid var(--edge)}
.jv-phone .jv-drawer details>*{margin-bottom:14px}.jv-phone .jv-drawer details .jv-reset{width:100%}
.jv-phone .jv-drawer summary{min-height:46px;display:flex;align-items:center;margin:0;color:var(--text)}
.jv-phone .jv-drawer summary::after{content:"+";margin-left:auto;font-size:22px;font-weight:300;color:var(--muted)}.jv-phone .jv-drawer details[open]>summary::after{content:"–"}
.jv-phone .jv-drawer .jv-hint{font-size:14px;line-height:1.45}
.jv-phone .jv-swatches{justify-content:space-between;gap:4px}
.ph-ideas::-webkit-scrollbar,.ph-head::-webkit-scrollbar,.pv-asks::-webkit-scrollbar{display:none}
@media (max-height:640px){.ph-ideas,.holo-tel{display:none}.ph-l{font-size:20px}}
@media (orientation:landscape) and (max-height:520px){.ph-core{width:min(38vw,44dvh)}.ph-ideas{display:none}.ph-l{font-size:20px}}
@media (prefers-reduced-motion:reduce){.ph *,.ph *::before,.ph *::after{animation:none!important}.ph-wait{background:none;color:var(--text)}}

/* Dynamic Island nổi trên đỉnh màn hình */
.di-wrap{position:fixed!important;top:max(env(safe-area-inset-top),10px);left:50%;transform:translateX(-50%);z-index:20;pointer-events:none;max-width:calc(100vw - 24px)}
.di-pill{display:flex;align-items:center;gap:9px;min-width:118px;max-width:340px;padding:7px 14px;border-radius:999px;
  background:#020408;border:1px solid rgba(255,255,255,.14);
  box-shadow:0 8px 28px rgba(0,0,0,.78),0 0 18px var(--di-glow,rgba(255,42,62,.28));
  transition:all .38s cubic-bezier(.22,1,.36,1)}
.di-wrap.di-cyan{--di-accent:#00e5ff;--di-glow:rgba(0,229,255,.36)}
.di-wrap.di-red{--di-accent:#ff2a3e;--di-glow:rgba(255,42,62,.32)}
.di-wrap.di-open .di-pill{min-width:250px;width:min(88vw,340px);border-radius:26px;padding:12px 16px 14px;
  border-color:color-mix(in srgb,var(--di-accent) 45%,rgba(255,255,255,.14))}
.di-dot{flex:none;width:9px;height:9px;border-radius:50%;background:var(--di-accent);box-shadow:0 0 10px var(--di-accent);animation:di-pulse 1.5s ease-in-out infinite}
.di-idle-lbl{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:10px;font-weight:700;letter-spacing:.2em;color:#e8f2ff;white-space:nowrap}
.di-content{flex:1;min-width:0;display:flex;flex-direction:column;gap:4px}
.di-top{display:flex;align-items:center;justify-content:space-between;gap:10px}
.di-top b{font-size:12px;font-weight:600;color:#ffffff;letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.di-step{margin:0;font-size:12px;line-height:1.35;color:#cbd5e1;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.di-eq{flex:none;display:flex;align-items:center;gap:2.5px;height:13px}
.di-eq i{width:2.5px;height:100%;border-radius:2px;background:var(--di-accent);transform:scaleY(.35);animation:ph-bar .7s ease-in-out infinite alternate}
.di-eq i:nth-child(2){animation-delay:-.45s}.di-eq i:nth-child(3){animation-delay:-.2s}.di-eq i:nth-child(4){animation-delay:-.6s}
.di-bar{position:relative;display:block;width:100%;height:2px;margin-top:4px;border-radius:2px;background:rgba(255,255,255,.12);overflow:hidden}
.di-bar i{position:absolute;inset:0;width:45%;border-radius:2px;background:var(--di-accent);animation:di-slide 1.3s ease-in-out infinite}
@keyframes di-pulse{0%,100%{opacity:.55;transform:scale(.9)}50%{opacity:1;transform:scale(1.15)}}
@keyframes di-slide{0%{transform:translateX(-110%)}100%{transform:translateX(260%)}}
`;
