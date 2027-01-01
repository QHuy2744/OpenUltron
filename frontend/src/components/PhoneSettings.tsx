import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ArrowLeft, AudioLines, ChevronRight, CircleHelp, ExternalLink, Heart, KeyRound, MessageSquareText, Monitor, Palette, type LucideIcon } from 'lucide-react';
import { cloudNames, errorText, openKeyPage } from '../lib/brain';
import { onWebPhone, type PhoneLink } from '../lib/phone';
import { NOTES, type Notes } from '../lib/releaseNotes';
import type { License } from '../lib/license';
import type { Settings } from '../pages/UltronPage';
import { OtherAi, PhoneLinkSettings, WebLinkSettings } from './PhoneLink';
import { GemmaStep, KeyStep, SETUP_CSS, useGemma } from './PhoneSetup';
import { UpdateRow, type UpdateState } from './PhoneUpdate';

/**
 * Cài đặt Ultron VN trên điện thoại (tương thích 100% kiểu dữ liệu Settings gốc).
 */
export type SettingsPage = 'menu' | 'ai' | 'gemma' | 'other' | 'pc' | 'voice' | 'talk' | 'look' | 'support' | 'about' | 'help' | 'notes';
const PARENT: Partial<Record<SettingsPage, SettingsPage>> = { gemma: 'ai', other: 'ai', help: 'about', notes: 'about' };
export const pageBefore = (page: SettingsPage): SettingsPage | null => (page === 'menu' ? null : PARENT[page] ?? 'menu');

const TITLES: Record<SettingsPage, string> = {
  menu: 'Cài đặt',
  ai: 'AI và API key',
  gemma: 'Gemma trên máy',
  other: 'AI khác',
  pc: 'PC của bạn',
  voice: 'Giọng nói & ngôn ngữ',
  talk: 'Hội thoại',
  look: 'Giao diện & màu sắc',
  support: 'Ủng hộ Ultron',
  about: 'Thông tin & trợ giúp',
  help: 'Bạn có thể nói gì',
  notes: 'Có gì mới',
};
const LANGS: Record<Settings['lang'], string> = {
  'vi-VN': 'Tiếng Việt',
  'en-IN': 'English (India)',
  'en-GB': 'English (UK)',
  'en-US': 'English (US)',
  'hi-IN': 'Hindi',
  'pt-BR': 'Português (Brasil)',
  'es-ES': 'Español',
  'it-IT': 'Italiano',
};
type LookId = Settings['orb'] | 'humanoid';
const LOOKS: [LookId, string, string][] = [
  ['neural', 'Lõi 3D Hologram', 'Quả cầu lưới 3D đỏ→xanh cyan kèm đồng hồ số'],
  ['classic', 'Lưới Web', 'Nhẹ hơn cho máy yếu'],
  ['humanoid', 'Humanoid', 'Người máy hologram toàn màn hình'],
];
const lookOf = (s: Settings): LookId => (s.look === 'humanoid' ? 'humanoid' : s.orb);
const HELP: [title: string, text: string, say?: string][] = [
  ['Trò chuyện', 'Chạm vào lõi 3D rồi nói, hoặc gõ ở thanh bên dưới.', 'Thời tiết hôm nay thế nào?'],
  ['Lệnh nhanh', 'Báo thức, hẹn giờ, nhạc, âm lượng, mở app chạy ngay không cần API key.', 'Đặt hẹn giờ 10 phút'],
  ['Nhìn qua camera', 'Bấm icon camera để hỏi về menu, đồ vật hoặc dịch chữ.', 'Dịch đoạn này giúp tôi'],
  ['Pilot điều khiển máy', 'Bấm icon tâm ngắm và nói tác vụ. Luôn hỏi trước khi gửi/mua/xóa.', 'Mở máy tính tính 5 cộng 4'],
  ['Ghi nhớ', 'Lưu ngay trên điện thoại.', 'Nhớ giúp tôi để xe ở tầng 3'],
  ['Đổi kiểu hiển thị', 'Bấm biểu tượng người máy ở góc trên.', 'Humanoid mode'],
  ['Kết nối PC', 'Khi nối PC, lệnh gửi về PC. Thêm “on my phone” để chạy tại máy.', 'Đặt báo thức 7 giờ trên điện thoại'],
];

const WEB_HELP = ['Trò chuyện', 'Nhìn qua camera'];

type Props = {
  page: SettingsPage;
  onPage: (p: SettingsPage | null) => void;
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  onReset: () => void;
  onLook: (look: Settings['look'], orb: Settings['orb']) => void;
  accents: Record<Settings['accent'], { label: string; c: string }>;
  pcVoices: readonly (readonly [id: string, name: string])[];
  phoneVoices: SpeechSynthesisVoice[];
  link: PhoneLink;
  linked: boolean;
  onLink: (l: PhoneLink) => void;
  onSave: (l: PhoneLink) => void;
  onScan: () => void;
  onForget: () => void;
  adhd: boolean | null;
  onAdhd: (on: boolean) => void;
  supporter: License | null;
  onKey: (key: string) => Promise<boolean>;
  onSupport: () => void;
  updates: UpdateState;
};

export function PhoneSettings(p: Props) {
  const { page, onPage: go, settings: s, update, link } = p;
  const web = onWebPhone();
  const gemma = useGemma();
  const title = useRef<HTMLHeadingElement>(null);
  const body = useRef<HTMLElement>(null);
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0;
    title.current?.focus({ preventScroll: true });
  }, [page]);

  const clouds = cloudNames(link);
  const version = p.updates.mine.split('-')[0];
  const found = p.updates.update?.version;
  const male = s.kokoroVoice[1] === 'm';
  const voiceName = !p.linked || s.engine !== 'browser' ? (male ? 'Nam' : 'Nữ') : 'Giọng máy';

  return (
    <aside ref={body} className="jv-drawer ps" role="dialog" aria-modal="true" aria-labelledby="ps-title">
      <style>{SETUP_CSS + CSS}</style>
      <header className="ps-head">
        <button className="ph-ico" onClick={() => go(pageBefore(page))} aria-label={page === 'menu' ? 'Đóng cài đặt' : 'Quay lại'}><ArrowLeft size={24} /></button>
        <h2 id="ps-title" ref={title} tabIndex={-1}>{TITLES[page]}</h2>
      </header>
      <div className="ps-page" key={page}>
        {page === 'menu' && (
          <>
            <Card>
              {!web && <Row icon={KeyRound} name="AI và API key" now={clouds.join(', ') || (gemma?.state === 'ready' ? 'Gemma trên máy' : 'Thêm API key miễn phí')} onClick={() => go('ai')} />}
              <Row icon={Monitor} name="PC của bạn" now={!web && link.standalone ? 'Không dùng' : p.linked ? 'Đã kết nối' : (web || link.address) && link.key ? 'Không phản hồi' : 'Chưa kết nối'} onClick={() => go('pc')} />
            </Card>
            <Card>
              <Row icon={AudioLines} name="Giọng nói & ngôn ngữ" now={`${voiceName}, ${LANGS[s.lang]}`} onClick={() => go('voice')} />
              <Row icon={MessageSquareText} name="Hội thoại" now={`Trả lời ${s.replyStyle === 'short' ? 'ngắn' : 'chi tiết'}${s.callMe ? `, gọi là ${s.callMe}` : ''}`} onClick={() => go('talk')} />
              <Row icon={Palette} name="Giao diện & màu sắc" now={`${LOOKS.find(([l]) => l === lookOf(s))?.[1]}, ${p.accents[s.accent].label}`} onClick={() => go('look')} />
            </Card>
            <Card>
              <Row icon={Heart} name="Ủng hộ Ultron" now={p.supporter ? `Cảm ơn, ${p.supporter.who}` : 'Miễn phí mã nguồn mở'} onClick={() => go('support')} />
              <Row icon={CircleHelp} name="Thông tin & trợ giúp" now={web ? 'Hướng dẫn, quyền riêng tư' : found ? `Có bản mới ${found}` : `Phiên bản ${version}`} dot={!!found} onClick={() => go('about')} />
            </Card>
          </>
        )}

        {page === 'ai' && (
          <>
            <div className="pu ps-pu"><KeyStep link={link} onSave={p.onSave} /></div>
            <Card>
              <Row name="Gemma trên máy" now={gemma?.state === 'ready' ? 'Sẵn sàng, chạy offline' : 'Riêng tư, miễn phí. 2.5 GB'} onClick={() => go('gemma')} />
              <Row name="AI khác" now={link.cloudKey ? 'Đã thêm key' : 'Bất kỳ dịch vụ chuẩn OpenAI'} onClick={() => go('other')} />
            </Card>
          </>
        )}
        {page === 'gemma' && <div className="pu ps-pu"><GemmaStep link={link} gemma={gemma} onSave={p.onSave} /></div>}
        {page === 'other' && <OtherAi link={link} onChange={p.onLink} onSave={p.onSave} />}

        {page === 'pc' && (
          <>
            {web ? (
              <WebLinkSettings link={link} linked={p.linked} onChange={p.onLink} onSave={p.onSave} onForget={p.onForget} />
            ) : (
              <PhoneLinkSettings link={link} linked={p.linked} onChange={p.onLink} onSave={p.onSave} onScan={p.onScan} onForget={p.onForget} />
            )}
            {p.linked && (
              <label>
                PC trả lời bằng
                <select value={s.model} onChange={(e) => update({ model: e.target.value as Settings['model'] })}>
                  <option value="ultron-free">Ưu tiên Cloud (nhanh, miễn phí)</option>
                  <option value="qwen3.5:2b">Model trên PC (riêng tư, chậm hơn)</option>
                </select>
              </label>
            )}
          </>
        )}

        {page === 'voice' && (
          <>
            <label>
              Ngôn ngữ bạn nói
              <select value={s.lang} onChange={(e) => update({ lang: e.target.value as Settings['lang'] })}>
                {(Object.keys(LANGS) as Settings['lang'][]).map((l) => <option key={l} value={l}>{LANGS[l]}</option>)}
              </select>
            </label>
            {p.linked && (
              <label>
                Bộ đọc giọng nói
                <select value={s.engine} onChange={(e) => update({ engine: e.target.value as Settings['engine'] })}>
                  <option value="ultron">Ultron (trầm, kim loại)</option>
                  <option value="browser">Giọng điện thoại (tức thì)</option>
                  <option value="kokoro">Kokoro (trên PC)</option>
                </select>
              </label>
            )}
            {!p.linked && !web ? (
              <Pick name="Giọng" now={male ? 'bm_george' : 'bf_emma'} from={[['bm_george', 'Nam'], ['bf_emma', 'Nữ']]} onPick={(v) => update({ kokoroVoice: v })} />
            ) : s.engine === 'browser' ? (
              <label>
                Giọng đọc (hỗ trợ Tiếng Việt & Anh)
                <select value={s.browserVoice} onChange={(e) => update({ browserVoice: e.target.value })}>
                  <option value="">Tự động</option>
                  {p.phoneVoices.filter((v) => /^(vi|en)/i.test(v.lang)).map((v) => <option key={v.name} value={v.name}>{v.name} · {v.lang}</option>)}
                </select>
              </label>
            ) : (
              <label>
                Giọng đọc
                <select value={s.kokoroVoice} onChange={(e) => update({ kokoroVoice: e.target.value })}>
                  {p.pcVoices.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </select>
              </label>
            )}
            <label>
              <span>Tốc độ đọc <output>{s.rate.toFixed(2)}×</output></span>
              <input type="range" min="0.7" max="1.5" step="0.05" value={s.rate} onChange={(e) => update({ rate: Number(e.target.value) })} />
            </label>
            <Card>
              <Switch name="Gọi “Ultron” để bắt đầu" now="Câu tiếp theo trong 30 giây không cần gọi lại" on={s.wakeWord} onFlip={(on) => update({ wakeWord: on })} />
            </Card>
          </>
        )}

        {page === 'talk' && (
          <>
            <Pick name="Độ dài trả lời" now={s.replyStyle} from={[['short', 'Ngắn gọn'], ['detailed', 'Chi tiết']]} onPick={(v) => update({ replyStyle: v })} />
            <label>
              Ultron gọi bạn là
              <input value={s.callMe} onChange={(e) => update({ callMe: e.target.value })} placeholder="Huy" />
            </label>
            <label>
              Người tạo ra (khi có ai hỏi)
              <input value={s.creator} onChange={(e) => update({ creator: e.target.value })} placeholder="Tên của bạn" />
              <small>Chỉ lưu trên máy này.</small>
            </label>
            {p.adhd !== null && (
              <Card>
                <Switch name="Chế độ ADHD" now="Trả lời ngắn, từng bước một (lưu trên PC)" on={p.adhd} onFlip={p.onAdhd} />
              </Card>
            )}
          </>
        )}

        {page === 'look' && (
          <>
            <fieldset>
              <legend>Kiểu hiển thị mặc định</legend>
              <Card>
                {LOOKS.filter(([l]) => !web || l !== 'humanoid').map(([l, name, about]) => (
                  <label key={l} className="ps-row">
                    <span><b>{name}</b><small>{about}</small></span>
                    <input type="radio" name="look" checked={lookOf(s) === l} onChange={() => p.onLook(l === 'humanoid' ? 'humanoid' : 'orb', l === 'humanoid' ? s.orb : l)} />
                  </label>
                ))}
              </Card>
            </fieldset>
            {!web && <p className="jv-hint">Mở app sẽ dùng kiểu này. Bạn có thể bấm icon trên góc để đổi nhanh.</p>}
            <fieldset>
              <legend>Màu nhấn <output>{p.accents[s.accent].label}</output></legend>
              <div className="jv-swatches">
                {(Object.keys(p.accents) as Settings['accent'][]).map((k) => (
                  <button key={k} className={s.accent === k ? 'on' : ''} style={{ '--sw': p.accents[k].c } as CSSProperties} onClick={() => update({ accent: k })} aria-label={p.accents[k].label} aria-pressed={s.accent === k} />
                ))}
              </div>
            </fieldset>
          </>
        )}

        {page === 'support' && <Support supporter={p.supporter} onKey={p.onKey} onSupport={p.onSupport} />}

        {page === 'about' && (
          <>
            {!web && <UpdateRow s={p.updates} />}
            <Card>
              {!web && <Row name="Có gì mới" now="Thay đổi ở từng phiên bản" onClick={() => go('notes')} />}
              <Row name="Bạn có thể nói gì" now="Ví dụ các câu lệnh" onClick={() => go('help')} />
            </Card>
            <Links from={[['problem', 'Báo lỗi', 'Mở GitHub. Đừng đăng API key'], ['privacy', 'Quyền riêng tư', 'Dữ liệu nào rời khỏi máy'], ['star', 'Mã nguồn', 'Open source, Nitish & cộng đồng']]} />
            <h3>Ghi công</h3>
            <Links from={[['instagram', 'Tác giả gốc: Nitish', '@mrashwathama trên Instagram'], ...(web ? [] : [['credits', 'Dự án mở', 'Công nghệ Pilot sử dụng'] as ['credits', string, string]])]} />
            <Reset onReset={p.onReset} />
          </>
        )}
        {page === 'help' && (
          <Card>
            {HELP.filter(([name]) => !web || WEB_HELP.includes(name)).map(([name, text, say]) => (
              <div key={name} className="ps-text">
                <b>{name}</b>
                <p>{text}</p>
                {say && <q>{say}</q>}
              </div>
            ))}
          </Card>
        )}
        {page === 'notes' && (
          <>
            {NOTES.map((n) => (
              <section key={n.version} aria-labelledby={`v${n.version}`}>
                <h3 id={`v${n.version}`}>Phiên bản {n.version}{n.version === version && <small>Bạn đang dùng bản này</small>}</h3>
                <Card><Changes notes={n} /></Card>
              </section>
            ))}
            <Links from={[['releases', 'Tất cả phiên bản', 'Trên GitHub']]} />
          </>
        )}
      </div>
    </aside>
  );
}

export function WhatsNew({ notes, onClose }: { notes: Notes; onClose: () => void }) {
  return (
    <div className="ph-scrim up-over" onClick={onClose}>
      <style>{CSS}</style>
      <section className="ph-sheet ps-new" role="dialog" aria-modal="true" aria-labelledby="ps-new" onClick={(e) => e.stopPropagation()}>
        <h2 id="ps-new">Có gì mới ở bản {notes.version}</h2>
        <div className="ps-scroll" tabIndex={0} role="group" aria-label="Thay đổi"><Changes notes={notes} /></div>
        <button className="ph-start" autoFocus onClick={onClose}>Đã hiểu</button>
      </section>
    </div>
  );
}

const Changes = ({ notes }: { notes: Notes }) => notes.items.map(([name, text]) => <div key={name} className="ps-text"><b>{name}</b><p>{text}</p></div>);
const Card = ({ children }: { children: ReactNode }) => <div className="ps-card">{children}</div>;

function Row({ icon: Icon, name, now, dot, out, onClick }: { icon?: LucideIcon; name: string; now: string; dot?: boolean; out?: boolean; onClick: () => void }) {
  return (
    <button className="ps-row" onClick={onClick}>
      {Icon && <Icon size={24} strokeWidth={1.75} aria-hidden />}
      <span><b>{name}</b><small className={dot ? 'on' : ''}>{now}</small></span>
      {out ? <ExternalLink size={18} aria-hidden /> : <ChevronRight size={20} aria-hidden />}
    </button>
  );
}

function Switch({ name, now, on, onFlip }: { name: string; now: string; on: boolean; onFlip: (on: boolean) => void }) {
  return (
    <label className="ps-row">
      <span><b>{name}</b><small>{now}</small></span>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onFlip(e.target.checked)} />
    </label>
  );
}

function Pick<T extends string>({ name, now, from, onPick }: { name: string; now: T; from: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div className="ps-pick">
      <span>{name}</span>
      <div className="ph-tabs pl-mode" role="group" aria-label={name}>
        {from.map(([v, label]) => <button key={v} aria-pressed={now === v} onClick={() => onPick(v)}>{label}</button>)}
      </div>
    </div>
  );
}

function Links({ from }: { from: [page: Parameters<typeof openKeyPage>[0], name: string, now: string][] }) {
  const [note, setNote] = useState('');
  return (
    <>
      <Card>
        {from.map(([page, name, now]) => <Row key={page} out name={name} now={now} onClick={() => (setNote(''), void openKeyPage(page).catch((e) => setNote(errorText(e))))} />)}
      </Card>
      {note && <p className="jv-hint" role="alert">{note}</p>}
    </>
  );
}

function Reset({ onReset }: { onReset: () => void }) {
  const [step, setStep] = useState<'' | 'ask' | 'done'>('');
  if (step !== 'ask')
    return (
      <>
        <button className="jv-reset" onClick={() => setStep('ask')}>Đặt lại cài đặt</button>
        {step && <p className="jv-hint" role="status">Xong. Các mục đã về mặc định.</p>}
      </>
    );
  return (
    <div className="ps-ask" role="alertdialog" aria-label="Đặt lại cài đặt?">
      <p>Giọng nói, ngôn ngữ, hội thoại và màu sắc sẽ về mặc định. API key, kết nối PC và bộ nhớ vẫn giữ nguyên.</p>
      <button className="jv-reset jv-go" onClick={() => (onReset(), setStep('done'))}>Có, đặt lại</button>
      <button className="jv-reset" autoFocus onClick={() => setStep('')}>Hủy</button>
    </div>
  );
}

function Support({ supporter, onKey, onSupport }: { supporter: Props['supporter']; onKey: Props['onKey']; onSupport: () => void }) {
  const [key, setKey] = useState('');
  const [bad, setBad] = useState(false);
  return (
    <>
      <p className="jv-hint">Ultron miễn phí và mã nguồn mở.</p>
      <button className="jv-reset jv-go" onClick={onSupport}>Ủng hộ Ultron</button>
      {supporter ? (
        <p className="jv-hint">Cảm ơn, {supporter.who}.</p>
      ) : (
        <form onSubmit={(e) => (e.preventDefault(), void onKey(key).then((ok) => setBad(!ok)))}>
          <label>
            Supporter key
            <input value={key} onChange={(e) => (setKey(e.target.value), setBad(false))} placeholder="PRO1...." spellCheck={false} autoCapitalize="none" />
          </label>
          <button className="jv-reset" disabled={!key.trim()}>Thêm key</button>
          <p className="jv-hint" role="status">
            {bad ? 'Key không hợp lệ hoặc đã hết hạn.' : 'Mọi tính năng chính đều miễn phí.'}
          </p>
        </form>
      )}
    </>
  );
}

const CSS = `
.jv-phone .jv-drawer.ps{position:fixed;inset:0;z-index:10;display:block;color-scheme:dark;padding-top:0;animation:ps-in .22s cubic-bezier(.2,.8,.2,1)}
.ps-head{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:8px;max-width:640px;margin:0 auto;padding:max(env(safe-area-inset-top),36px) 0 14px;background:#060a14}
.ps-head .ph-ico{flex:none;margin-left:-10px}
.jv-phone .ps-head h2{flex:1;min-width:0;line-height:1.15;outline:none;overflow-wrap:anywhere}
.ps-page{display:flex;flex-direction:column;gap:22px;max-width:640px;margin:0 auto;padding-top:6px;animation:ps-in .22s cubic-bezier(.2,.8,.2,1)}
@keyframes ps-in{from{opacity:0;transform:translateX(24px)}}
.ps-card{overflow:hidden;border:1px solid var(--edge);border-radius:22px;background:#0d1424}
.ps-card>*+*{border-top:1px solid var(--edge)}
.jv-phone .jv-drawer .ps-row{display:flex;flex-direction:row;align-items:center;gap:18px;width:100%;min-height:70px;padding:12px 18px;border-width:0;background:none;color:var(--text);text-align:left;font:400 16px/1.35 "Geist Variable",sans-serif}
.ps-card>.ps-row+.ps-row{border-top:1px solid var(--edge)!important}
.ps-row:active{background:rgba(255,255,255,.07)}
.ps-row:focus-visible{outline-offset:-3px}
.ps-row>svg{flex:none;color:var(--muted)}.ps-row>svg:first-child{color:#00e5ff}
.ps-row span{flex:1;min-width:0}.ps b,.ps-new b{font-weight:500}.ps-row b{display:block;font-size:16px}
.ps small{display:block;margin-top:2px;font-size:13px;line-height:1.4;color:var(--muted);overflow-wrap:anywhere}
.ps small.on{color:var(--text)}.ps small.on::before{content:"";display:inline-block;width:8px;height:8px;margin-right:8px;border-radius:50%;background:#00e5ff}
.ps legend output{float:none;margin-left:10px;font-size:15px;font-weight:400;color:var(--muted)}
.ps-pick{display:flex;flex-direction:column;gap:8px;font-size:15px;color:var(--muted)}
.ps-pick .ph-tabs button,.ps .pl-mode button{min-width:0;padding-inline:8px;overflow-wrap:anywhere}
.ps input[type=radio]{flex:none;width:24px;height:24px;margin:0;accent-color:#00e5ff}
.ps-text{padding:16px 18px;font-size:15px;line-height:1.45}.ps-text b{font-size:16px}
.ps-text p{margin:4px 0 0;color:var(--muted);text-wrap:pretty}.ps-text q{display:block;margin-top:8px;color:var(--text)}
.ps h3{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 12px;margin:0 0 10px;font:500 17px/1.3 "Geist Variable",sans-serif;color:var(--text)}
.ps h3 small{margin:0}
.ps form,.ps-ask{display:flex;flex-direction:column;gap:14px}.ps-ask p{margin:0;font-size:15px;line-height:1.45;color:var(--text)}
.ps .jv-hint{margin:0}.ps .jv-reset{flex:none}
.jv-phone .jv-drawer .pu.ps-pu{position:static;padding:0;overflow:visible;background:none}
.jv-phone .ps-new{height:auto;max-height:86dvh;padding:28px 0 max(env(safe-area-inset-bottom),20px)}
.ps-new h2{margin:0;padding:0 24px 8px;font:400 24px/1.2 "Geist Variable",sans-serif;letter-spacing:-.02em}
.ps-scroll{flex:1;min-height:0;overflow-y:auto;padding:0 6px;margin-bottom:14px}.ps-scroll>*+*{border-top:1px solid var(--edge)}
.ps-new .ph-start{flex:none}
.jv-phone .ps .jv-swatches{flex-wrap:wrap;justify-content:flex-start;gap:12px}
@media (prefers-reduced-motion:reduce){.jv-phone .jv-drawer.ps,.ps-page{animation:none}}
`;
