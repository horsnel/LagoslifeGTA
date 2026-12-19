import { useState } from 'react';
import {
  CITY_CONFIGS,
  DEFAULT_HERO_AVATAR,
  type AccessoryId,
  type AvatarConfig,
  type BeardStyle,
  type BodyBuild,
  type BottomStyle,
  type CityId,
  type FacePreset,
  type FootwearStyle,
  type HairStyle,
  type TopStyle,
} from '../shared/world.ts';
import { useGameStore, type PlayerSnapshot } from '../store/gameStore.ts';
import { AvatarPreview } from './AvatarPreview.tsx';

type CreatorTab = 'presets' | 'face' | 'clothing' | 'gear';

const OUTFIT_PRESETS: Array<{ id: string; label: string; config: Partial<AvatarConfig> }> = [
  {
    id: 'street_bomber',
    label: 'Lagos Street',
    config: DEFAULT_HERO_AVATAR,
  },
  {
    id: 'crown_tee',
    label: 'Crown Tee',
    config: {
      outfit: 'crown_tee',
      topStyle: 'tshirt',
      bottomStyle: 'cargo',
      footwearStyle: 'sneakers',
      shirtColor: '#18181b',
      outerColor: '#18181b',
      pantsColor: '#1f232b',
      shoeColor: '#f4f4f5',
      accessories: ['chain', 'watch', 'earbuds'],
    },
  },
  {
    id: 'ankara',
    label: 'Ankara Drip',
    config: {
      outfit: 'ankara',
      topStyle: 'shirt',
      bottomStyle: 'trousers',
      footwearStyle: 'slippers',
      shirtColor: '#d97706',
      outerColor: '#d97706',
      pantsColor: '#1e293b',
      shoeColor: '#5c3a21',
      accessories: ['watch', 'chain'],
    },
  },
  {
    id: 'varsity',
    label: 'Varsity',
    config: {
      outfit: 'varsity',
      topStyle: 'jacket',
      bottomStyle: 'jeans',
      footwearStyle: 'sneakers',
      shirtColor: '#f4f4f5',
      outerColor: '#14171f',
      pantsColor: '#24364a',
      shoeColor: '#f8fafc',
      accessories: ['bag', 'watch', 'earbuds'],
    },
  },
];

const SKIN_OPTIONS = ['#3a2014', '#4f2c1b', '#6b3f28', '#835136', '#9d6848'];
const HAIR_STYLES: HairStyle[] = ['fade', 'afro', 'twists', 'braids', 'locs', 'bun'];
const BEARD_STYLES: BeardStyle[] = ['boxed', 'goatee', 'stubble', 'clean'];
const FACE_PRESETS: FacePreset[] = ['defined', 'broad', 'angular'];
const BUILD_PRESETS: BodyBuild[] = ['lean', 'athletic', 'broad'];

const TOP_OPTIONS: Array<{ id: TopStyle; label: string }> = [
  { id: 'bomber_hoodie', label: 'Bomber' },
  { id: 'hoodie', label: 'Hoodie' },
  { id: 'jacket', label: 'Jacket' },
  { id: 'shirt', label: 'Shirt' },
  { id: 'tshirt', label: 'T-Shirt' },
];
const BOTTOM_OPTIONS: Array<{ id: BottomStyle; label: string }> = [
  { id: 'distressed_jeans', label: 'Ripped Jeans' },
  { id: 'jeans', label: 'Jeans' },
  { id: 'cargo', label: 'Cargo' },
  { id: 'trousers', label: 'Trousers' },
];
const FOOTWEAR_OPTIONS: Array<{ id: FootwearStyle; label: string }> = [
  { id: 'combat_boots', label: 'Boots' },
  { id: 'sneakers', label: 'Sneakers' },
  { id: 'slippers', label: 'Slippers' },
];

const OUTER_COLORS = ['#2d2f33', '#14171f', '#3d332a', '#21352d', '#3a2228', '#334155'];
const INNER_COLORS = ['#e8e5df', '#18181b', '#f59e0b', '#10b981', '#0ea5e9', '#dc2626'];
const PANTS_COLORS = ['#24364a', '#1b2028', '#3f3428', '#1e293b', '#0f4c5c'];
const SHOE_COLORS = ['#18181b', '#3f2e21', '#e5e7eb', '#57534e'];

const ACCESSORY_OPTIONS: Array<{ id: AccessoryId; label: string }> = [
  { id: 'bag', label: 'Crossbody Bag' },
  { id: 'chain', label: 'Cuban Chain' },
  { id: 'watch', label: 'Chrono Watch' },
  { id: 'earbuds', label: 'Earbuds' },
  { id: 'tattoo', label: 'Tattoos' },
];

function SwatchRow({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: string[];
  value: string;
  onChange: (c: string) => void;
}) {
  return (
    <div>
      <span className="text-[11px] text-zinc-400 block mb-1">{label}</span>
      <div className="flex gap-1.5 flex-wrap">
        {options.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`${label} ${c}`}
            onClick={() => onChange(c)}
            style={{ backgroundColor: c }}
            className={`w-5 h-5 rounded-full cursor-pointer border border-white/15 ${
              value.toLowerCase() === c.toLowerCase() ? 'ring-2 ring-amber-400 ring-offset-1 ring-offset-zinc-900' : ''
            }`}
          />
        ))}
      </div>
    </div>
  );
}

export function AuthGate({ onNavigateCity }: { onNavigateCity: (city: CityId) => void }) {
  const activeCity = useGameStore((s) => s.activeCity);
  const detectedCity = useGameStore((s) => s.detectedCity);
  const setAuth = useGameStore((s) => s.setAuth);
  const showToast = useGameStore((s) => s.showToast);

  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [creatorTab, setCreatorTab] = useState<CreatorTab>('presets');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [avatar, setAvatar] = useState<AvatarConfig>({
    ...DEFAULT_HERO_AVATAR,
    accessories: [...(DEFAULT_HERO_AVATAR.accessories || [])],
  });

  const toggleAccessory = (id: AccessoryId) => {
    setAvatar((prev) => {
      const next = new Set(prev.accessories ?? []);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return { ...prev, accessories: Array.from(next) };
    });
  };

  const handleCitySelect = async (city: CityId) => {
    onNavigateCity(city);
    await fetch('/api/geo/preference', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ city }),
    }).catch(() => {});
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const payload =
        mode === 'register'
          ? { username: username.trim(), password, city: activeCity, avatar }
          : { username: username.trim(), password };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { token?: string; player?: PlayerSnapshot; error?: string };
      if (!res.ok || !data.token || !data.player) {
        setError(data.error || 'Authentication failed.');
        return;
      }
      setAuth(data.token, data.player);
      onNavigateCity(data.player.currentCity);
      const bgLabel = data.player.background === 'nepo' ? 'Nepo (Paid Home + Trust Grant)' : 'Lapo (Microloan + Weekly Rent)';
      showToast(`Signed in to ${CITY_CONFIGS[data.player.currentCity].name} · Origin: ${bgLabel}`, 'ok');
    } catch {
      setError('Network error connecting to simulation server.');
    } finally {
      setSubmitting(false);
    }
  };

  const cityCfg = CITY_CONFIGS[activeCity];
  const currentAccessories = new Set(avatar.accessories ?? []);

  return (
    <div className="fixed inset-0 z-30 overflow-y-auto bg-zinc-950/95 flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-5xl bg-zinc-900 border border-zinc-800 rounded-2xl p-4 sm:p-6 shadow-2xl my-auto">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 border-b border-zinc-800 pb-4 mb-5">
          <div>
            <p className="text-[11px] text-zinc-400 tracking-wide">
              Multinational 3D Life Simulation · Detected Region: {CITY_CONFIGS[detectedCity].name}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-0.5">
              Lagos Life: Continental
            </h1>
          </div>

          <div className="flex items-center gap-1 p-1 bg-zinc-950 border border-zinc-800 rounded-xl overflow-x-auto">
            {(['lagos', 'accra', 'nairobi', 'diaspora'] as CityId[]).map((cid) => (
              <button
                key={cid}
                type="button"
                onClick={() => handleCitySelect(cid)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeCity === cid ? 'bg-amber-500 text-zinc-950' : 'text-zinc-300 hover:text-white'
                }`}
              >
                {CITY_CONFIGS[cid].name}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          {/* Left: Interactive 3D Character Studio */}
          <div className="md:col-span-6 space-y-3">
            <AvatarPreview avatar={avatar} />
            <div className="flex items-center justify-between text-[11px] text-zinc-400 px-0.5">
              <span>
                {cityCfg.name}, {cityCfg.country} · {cityCfg.currencyCode} ({cityCfg.currencySymbol})
              </span>
              <span className="text-zinc-500">
                {Math.round((avatar.heightScale ?? 1) * 180)}cm · {avatar.build || 'athletic'}
              </span>
            </div>
          </div>

          {/* Right: Customization Studio + Account Form */}
          <div className="md:col-span-6 flex flex-col justify-between space-y-4">
            <div className="flex items-center gap-2 border-b border-zinc-800 pb-2.5">
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                  mode === 'register' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Create Citizen
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                  mode === 'login' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Sign In
              </button>
            </div>

            {mode === 'register' && (
              <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-3 space-y-3">
                <div className="grid grid-cols-4 gap-1 bg-zinc-900 p-0.5 rounded-lg">
                  {([
                    ['presets', 'Presets'],
                    ['face', 'Face'],
                    ['clothing', 'Clothing'],
                    ['gear', 'Gear'],
                  ] as Array<[CreatorTab, string]>).map(([tabId, label]) => (
                    <button
                      key={tabId}
                      type="button"
                      onClick={() => setCreatorTab(tabId)}
                      className={`py-1.5 text-[11px] font-semibold rounded-md cursor-pointer transition-colors ${
                        creatorTab === tabId ? 'bg-amber-500 text-zinc-950' : 'text-zinc-400 hover:text-zinc-100'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {creatorTab === 'presets' && (
                  <div className="grid grid-cols-2 gap-2">
                    {OUTFIT_PRESETS.map((p) => {
                      const active = avatar.outfit === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() =>
                            setAvatar((prev) => ({
                              ...prev,
                              ...p.config,
                              accessories: [...(p.config.accessories ?? prev.accessories ?? [])],
                            }))
                          }
                          className={`px-3 py-2 text-left rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                            active
                              ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                              : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700'
                          }`}
                        >
                          <div>{p.label}</div>
                          <div className="text-[10px] font-normal text-zinc-400 capitalize mt-0.5">
                            {(p.config.topStyle || '').replace('_', ' ')} · {(p.config.bottomStyle || '').replace('_', ' ')}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {creatorTab === 'face' && (
                  <div className="space-y-2.5">
                    <SwatchRow
                      label="Skin Tone"
                      options={SKIN_OPTIONS}
                      value={avatar.skinTone}
                      onChange={(skinTone) => setAvatar((a) => ({ ...a, skinTone }))}
                    />

                    <div>
                      <span className="text-[11px] text-zinc-400 block mb-1">Hairstyle</span>
                      <div className="flex flex-wrap gap-1.5">
                        {HAIR_STYLES.map((hs) => (
                          <button
                            key={hs}
                            type="button"
                            onClick={() => setAvatar((a) => ({ ...a, hairStyle: hs }))}
                            className={`px-2 py-1 text-[11px] rounded border capitalize cursor-pointer ${
                              avatar.hairStyle === hs
                                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                                : 'border-zinc-800 bg-zinc-900 text-zinc-300'
                            }`}
                          >
                            {hs}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="text-[11px] text-zinc-400 block mb-1">Beard</span>
                        <div className="flex flex-wrap gap-1">
                          {BEARD_STYLES.map((bs) => (
                            <button
                              key={bs}
                              type="button"
                              onClick={() => setAvatar((a) => ({ ...a, beardStyle: bs }))}
                              className={`px-2 py-0.5 text-[10px] rounded border capitalize cursor-pointer ${
                                (avatar.beardStyle || 'boxed') === bs
                                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                                  : 'border-zinc-800 bg-zinc-900 text-zinc-300'
                              }`}
                            >
                              {bs}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <span className="text-[11px] text-zinc-400 block mb-1">Face Structure</span>
                        <div className="flex flex-wrap gap-1">
                          {FACE_PRESETS.map((fp) => (
                            <button
                              key={fp}
                              type="button"
                              onClick={() => setAvatar((a) => ({ ...a, facePreset: fp }))}
                              className={`px-2 py-0.5 text-[10px] rounded border capitalize cursor-pointer ${
                                (avatar.facePreset || 'defined') === fp
                                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                                  : 'border-zinc-800 bg-zinc-900 text-zinc-300'
                              }`}
                            >
                              {fp}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div>
                        <span className="text-[11px] text-zinc-400 block mb-1">Build</span>
                        <div className="flex gap-1">
                          {BUILD_PRESETS.map((b) => (
                            <button
                              key={b}
                              type="button"
                              onClick={() => setAvatar((a) => ({ ...a, build: b }))}
                              className={`px-2 py-0.5 text-[10px] rounded border capitalize cursor-pointer ${
                                (avatar.build || 'athletic') === b
                                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                                  : 'border-zinc-800 bg-zinc-900 text-zinc-300'
                              }`}
                            >
                              {b}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <span className="text-[11px] text-zinc-400 block mb-1">
                          Height ({Math.round((avatar.heightScale ?? 1) * 180)}cm)
                        </span>
                        <input
                          type="range"
                          min={0.94}
                          max={1.07}
                          step={0.01}
                          value={avatar.heightScale ?? 1}
                          onChange={(e) => setAvatar((a) => ({ ...a, heightScale: parseFloat(e.target.value) }))}
                          className="w-full accent-amber-500 cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {creatorTab === 'clothing' && (
                  <div className="space-y-2.5">
                    <div>
                      <span className="text-[11px] text-zinc-400 block mb-1">Top Layer</span>
                      <div className="flex flex-wrap gap-1.5">
                        {TOP_OPTIONS.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setAvatar((a) => ({ ...a, topStyle: t.id }))}
                            className={`px-2 py-1 text-[11px] rounded border cursor-pointer ${
                              (avatar.topStyle || 'bomber_hoodie') === t.id
                                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                                : 'border-zinc-800 bg-zinc-900 text-zinc-300'
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="text-[11px] text-zinc-400 block mb-1">Bottoms</span>
                        <div className="flex flex-wrap gap-1">
                          {BOTTOM_OPTIONS.map((b) => (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => setAvatar((a) => ({ ...a, bottomStyle: b.id }))}
                              className={`px-2 py-0.5 text-[10px] rounded border cursor-pointer ${
                                (avatar.bottomStyle || 'distressed_jeans') === b.id
                                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                                  : 'border-zinc-800 bg-zinc-900 text-zinc-300'
                              }`}
                            >
                              {b.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <span className="text-[11px] text-zinc-400 block mb-1">Footwear</span>
                        <div className="flex flex-wrap gap-1">
                          {FOOTWEAR_OPTIONS.map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              onClick={() => setAvatar((a) => ({ ...a, footwearStyle: f.id }))}
                              className={`px-2 py-0.5 text-[10px] rounded border cursor-pointer ${
                                (avatar.footwearStyle || 'combat_boots') === f.id
                                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                                  : 'border-zinc-800 bg-zinc-900 text-zinc-300'
                              }`}
                            >
                              {f.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 pt-1">
                      <SwatchRow
                        label="Outerwear"
                        options={OUTER_COLORS}
                        value={avatar.outerColor || '#2d2f33'}
                        onChange={(outerColor) => setAvatar((a) => ({ ...a, outerColor }))}
                      />
                      <SwatchRow
                        label="Inner Shirt"
                        options={INNER_COLORS}
                        value={avatar.shirtColor}
                        onChange={(shirtColor) => setAvatar((a) => ({ ...a, shirtColor }))}
                      />
                      <SwatchRow
                        label="Pants"
                        options={PANTS_COLORS}
                        value={avatar.pantsColor}
                        onChange={(pantsColor) => setAvatar((a) => ({ ...a, pantsColor }))}
                      />
                      <SwatchRow
                        label="Footwear"
                        options={SHOE_COLORS}
                        value={avatar.shoeColor}
                        onChange={(shoeColor) => setAvatar((a) => ({ ...a, shoeColor }))}
                      />
                    </div>
                  </div>
                )}

                {creatorTab === 'gear' && (
                  <div className="grid grid-cols-2 gap-2">
                    {ACCESSORY_OPTIONS.map((acc) => {
                      const on = currentAccessories.has(acc.id);
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() => toggleAccessory(acc.id)}
                          className={`px-3 py-2 rounded-lg border text-xs font-medium text-left flex items-center justify-between cursor-pointer transition-colors ${
                            on
                              ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                              : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          <span>{acc.label}</span>
                          <span className={`text-[10px] font-bold ${on ? 'text-amber-400' : 'text-zinc-600'}`}>
                            {on ? 'ON' : 'OFF'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-zinc-300 mb-1">Username</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={20}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. Tunde_Lekki"
                    className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-700 text-sm text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-zinc-300 mb-1">Password</label>
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="At least 4 chars"
                    className="w-full px-3 py-2 rounded-lg bg-zinc-950 border border-zinc-700 text-sm text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              {error && <div className="text-xs text-red-400 bg-red-950/60 border border-red-900 rounded-lg px-3 py-2">{error}</div>}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 font-bold text-sm transition-colors cursor-pointer"
              >
                {submitting ? 'Connecting to City Instance...' : mode === 'register' ? `Enter ${cityCfg.name}` : 'Resume Life'}
              </button>
            </form>

            <div className="text-[11px] text-zinc-400 pt-2 border-t border-zinc-800 flex flex-wrap gap-x-3 gap-y-1">
              <span>WASD / Joystick to move</span>
              <span>·</span>
              <span>Shift to sprint</span>
              <span>·</span>
              <span>Space to jump</span>
              <span>·</span>
              <span>E to interact</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
