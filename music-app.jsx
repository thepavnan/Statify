import { useState, useEffect, useRef, useCallback } from "react";

const API = "http://localhost:8000/api";

// ── API helpers ───────────────────────────────────────────
async function api(path, opts = {}) {
  const res = await fetch(`${API}${path}`, opts);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

function formatTime(s) {
  if (!s || isNaN(s)) return "0:00";
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

// ── Progress Circle ───────────────────────────────────────
function ProgressCircle({ progress, size = 120, children }) {
  const [anim, setAnim] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setAnim(progress), 80);
    return () => clearTimeout(t);
  }, [progress]);

  const sw = 4, r = (size - sw * 2) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (anim / 100) * circ;

  return (
    <div style={{ position: "relative", width: size, height: size, margin: "0 auto" }}>
      <svg width={size} height={size} style={{ position: "absolute", transform: "rotate(-90deg)" }}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={sw} />
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="#1DB954" strokeWidth={sw}
          strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 1s cubic-bezier(.4,0,.2,1)" }} />
      </svg>
      <div style={{
        position: "absolute", top: sw+2, left: sw+2,
        width: size-(sw+2)*2, height: size-(sw+2)*2,
        borderRadius: "50%", overflow: "hidden",
      }}>{children}</div>
    </div>
  );
}

// ── Equalizer bars ────────────────────────────────────────
function EqBars({ color = "#1DB954" }) {
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: 16 }}>
      {[0, 0.15, 0.3].map((d, i) => (
        <div key={i} style={{
          width: 3, borderRadius: 1, background: color,
          animation: `eqBounce .7s ease-in-out ${d}s infinite alternate`,
        }} />
      ))}
    </div>
  );
}

// ── Modal ─────────────────────────────────────────────────
function Modal({ open, onClose, title, children }) {
  if (!open) return null;
  return (
    <div onClick={onClose} style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)",
      display: "flex", alignItems: "center", justifyContent: "center",
      zIndex: 1000, backdropFilter: "blur(8px)",
      animation: "fadeIn .2s ease",
    }}>
      <div onClick={e => e.stopPropagation()} style={{
        background: "#1a1a1a", borderRadius: 16, padding: 32,
        width: "100%", maxWidth: 480, border: "1px solid rgba(255,255,255,0.08)",
        animation: "scaleIn .25s ease",
      }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 24 }}>
          <h3 style={{ fontSize: 18, fontWeight: 700 }}>{title}</h3>
          <button onClick={onClose} style={{
            background: "rgba(255,255,255,0.06)", border: "none", color: "#fff",
            width: 32, height: 32, borderRadius: 8, cursor: "pointer", fontSize: 16,
          }}>×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

// ── Input field ───────────────────────────────────────────
function Field({ label, ...props }) {
  return (
    <div style={{ marginBottom: 16 }}>
      <label style={{ display: "block", fontSize: 12, color: "rgba(255,255,255,0.5)", marginBottom: 6, fontWeight: 500 }}>
        {label}
      </label>
      <input {...props} style={{
        width: "100%", padding: "10px 14px", borderRadius: 10,
        border: "1px solid rgba(255,255,255,0.08)", background: "rgba(255,255,255,0.04)",
        color: "#fff", fontSize: 14, fontFamily: "'DM Sans',sans-serif", outline: "none",
        ...props.style,
      }} />
    </div>
  );
}

// ── Button ────────────────────────────────────────────────
function Btn({ children, variant = "primary", ...props }) {
  const styles = {
    primary: { background: "#1DB954", color: "#000", fontWeight: 600 },
    ghost: { background: "rgba(255,255,255,0.06)", color: "#fff" },
    danger: { background: "rgba(220,38,38,0.15)", color: "#ef4444", border: "1px solid rgba(220,38,38,0.2)" },
  };
  return (
    <button {...props} style={{
      padding: "10px 20px", borderRadius: 10, border: "none",
      cursor: "pointer", fontSize: 13, fontFamily: "'DM Sans',sans-serif",
      transition: "opacity .2s", ...styles[variant], ...props.style,
    }}>{children}</button>
  );
}

// ══════════════════════════════════════════════════════════
// MAIN APP
// ══════════════════════════════════════════════════════════
export default function MusicApp() {
  const [artists, setArtists] = useState([]);
  const [selectedArtistId, setSelectedArtistId] = useState(null);
  const [artistDetail, setArtistDetail] = useState(null);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Modals
  const [showAddArtist, setShowAddArtist] = useState(false);
  const [showAddTrack, setShowAddTrack] = useState(false);

  // Player state
  const [currentTrack, setCurrentTrack] = useState(null); // { track, artist }
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const audioRef = useRef(new Audio());

  // ── Fetch artists ─────────────────────────────────────
  const fetchArtists = useCallback(async () => {
    try {
      setLoading(true);
      const data = await api(`/artists/${search ? `?search=${encodeURIComponent(search)}` : ""}`);
      setArtists(data);
      setError(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => { fetchArtists(); }, [fetchArtists]);

  // ── Fetch artist detail ───────────────────────────────
  const fetchArtistDetail = useCallback(async (id) => {
    try {
      const data = await api(`/artists/${id}`);
      setArtistDetail(data);
    } catch (e) {
      setError(e.message);
    }
  }, []);

  useEffect(() => {
    if (selectedArtistId) fetchArtistDetail(selectedArtistId);
  }, [selectedArtistId, fetchArtistDetail]);

  // ── Audio player logic ────────────────────────────────
  const audioEl = audioRef.current;

  useEffect(() => {
    const el = audioRef.current;
    const onTime = () => setProgress(el.currentTime);
    const onDur = () => setDuration(el.duration);
    const onEnd = () => { setIsPlaying(false); handleMarkListened(); };

    el.addEventListener("timeupdate", onTime);
    el.addEventListener("loadedmetadata", onDur);
    el.addEventListener("ended", onEnd);

    return () => {
      el.removeEventListener("timeupdate", onTime);
      el.removeEventListener("loadedmetadata", onDur);
      el.removeEventListener("ended", onEnd);
    };
  }, []);

  useEffect(() => { audioEl.volume = volume; }, [volume]);

  const handleMarkListened = async () => {
    if (!currentTrack) return;
    try {
      await api(`/tracks/${currentTrack.track.id}/listened`, { method: "POST" });
      if (selectedArtistId) fetchArtistDetail(selectedArtistId);
      fetchArtists();
    } catch {}
  };

  const playTrack = (track, artist) => {
    if (!track.audio_url) return;
    if (currentTrack?.track.id === track.id && isPlaying) {
      audioEl.pause();
      setIsPlaying(false);
      return;
    }
    if (currentTrack?.track.id === track.id) {
      audioEl.play();
      setIsPlaying(true);
      return;
    }
    audioEl.src = `http://localhost:8000${track.audio_url}`;
    audioEl.load();
    audioEl.play();
    setCurrentTrack({ track, artist });
    setIsPlaying(true);
    setProgress(0);
  };

  const togglePlay = () => {
    if (isPlaying) { audioEl.pause(); } else { audioEl.play(); }
    setIsPlaying(!isPlaying);
  };

  const seekTo = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = (e.clientX - rect.left) / rect.width;
    audioEl.currentTime = pct * duration;
  };

  // ── Add Artist ────────────────────────────────────────
  const [newArtist, setNewArtist] = useState({ name: "", avatar_url: "" });
  const handleAddArtist = async () => {
    if (!newArtist.name.trim()) return;
    try {
      await api("/artists/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newArtist),
      });
      setNewArtist({ name: "", avatar_url: "" });
      setShowAddArtist(false);
      fetchArtists();
    } catch (e) { setError(e.message); }
  };

  // ── Delete Artist ─────────────────────────────────────
  const handleDeleteArtist = async (id) => {
    if (!confirm("Видалити артиста та всі його треки?")) return;
    try {
      await api(`/artists/${id}`, { method: "DELETE" });
      if (selectedArtistId === id) {
        setSelectedArtistId(null);
        setArtistDetail(null);
      }
      fetchArtists();
    } catch (e) { setError(e.message); }
  };

  // ── Add Track ─────────────────────────────────────────
  const [newTrack, setNewTrack] = useState({ title: "", album: "" });
  const [audioFile, setAudioFile] = useState(null);
  const fileInputRef = useRef(null);

  const handleAddTrack = async () => {
    if (!newTrack.title.trim() || !selectedArtistId) return;
    try {
      const form = new FormData();
      form.append("artist_id", selectedArtistId);
      form.append("title", newTrack.title);
      if (newTrack.album) form.append("album", newTrack.album);
      if (audioFile) form.append("audio", audioFile);
      await api("/tracks/", { method: "POST", body: form });
      setNewTrack({ title: "", album: "" });
      setAudioFile(null);
      setShowAddTrack(false);
      fetchArtistDetail(selectedArtistId);
      fetchArtists();
    } catch (e) { setError(e.message); }
  };

  // ── Delete Track ──────────────────────────────────────
  const handleDeleteTrack = async (trackId) => {
    try {
      await api(`/tracks/${trackId}`, { method: "DELETE" });
      if (currentTrack?.track.id === trackId) {
        audioEl.pause();
        setCurrentTrack(null);
        setIsPlaying(false);
      }
      fetchArtistDetail(selectedArtistId);
      fetchArtists();
    } catch (e) { setError(e.message); }
  };

  // ── Mounted animation ─────────────────────────────────
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const filteredArtists = artists;

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:opsz,wght@9..40,300;9..40,500;9..40,700&family=Playfair+Display:wght@700&display=swap');
        * { margin:0; padding:0; box-sizing:border-box; }
        @keyframes eqBounce { 0%{height:4px} 100%{height:16px} }
        @keyframes fadeIn { from{opacity:0} to{opacity:1} }
        @keyframes fadeUp { from{opacity:0;transform:translateY(14px)} to{opacity:1;transform:translateY(0)} }
        @keyframes scaleIn { from{opacity:0;transform:scale(.95)} to{opacity:1;transform:scale(1)} }
        @keyframes slideIn { from{opacity:0;transform:translateX(-10px)} to{opacity:1;transform:translateX(0)} }
        @keyframes pulse { 0%,100%{box-shadow:0 0 20px rgba(29,185,84,.12)} 50%{box-shadow:0 0 35px rgba(29,185,84,.28)} }
        ::-webkit-scrollbar{width:6px} ::-webkit-scrollbar-track{background:transparent}
        ::-webkit-scrollbar-thumb{background:rgba(255,255,255,.1);border-radius:3px}
        input[type=range]{-webkit-appearance:none;height:4px;background:rgba(255,255,255,.1);border-radius:2px;outline:none}
        input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:12px;height:12px;border-radius:50%;background:#1DB954;cursor:pointer}
      `}</style>

      <div style={{
        display: "flex", height: "100vh", background: "#0a0a0a",
        fontFamily: "'DM Sans',sans-serif", color: "#fff", overflow: "hidden",
      }}>
        {/* ═══ SIDEBAR ═══ */}
        <aside style={{
          width: 250, background: "linear-gradient(180deg,#0f0f0f,#080808)",
          padding: "28px 20px", display: "flex", flexDirection: "column",
          borderRight: "1px solid rgba(255,255,255,.04)",
          opacity: mounted ? 1 : 0, transition: "opacity .5s",
        }}>
          <div style={{ marginBottom: 40 }}>
            <h1 style={{
              fontFamily: "'Playfair Display',serif", fontSize: 26,
              background: "linear-gradient(135deg,#1DB954,#1ed760)",
              WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
            }}>Music</h1>
            <div style={{ width: 30, height: 2, background: "#1DB954", marginTop: 8, borderRadius: 1 }} />
          </div>

          <nav style={{ display: "flex", flexDirection: "column", gap: 4, marginBottom: 32 }}>
            {[
              { icon: "🏠", label: "Головна", action: () => { setSelectedArtistId(null); setArtistDetail(null); } },
              { icon: "➕", label: "Додати артиста", action: () => setShowAddArtist(true) },
            ].map((item, i) => (
              <button key={i} onClick={item.action} style={{
                display: "flex", alignItems: "center", gap: 12,
                padding: "11px 14px", borderRadius: 10, border: "none",
                cursor: "pointer", fontSize: 14, fontFamily: "'DM Sans',sans-serif",
                background: i === 0 && !selectedArtistId ? "rgba(29,185,84,.12)" : "transparent",
                color: i === 0 && !selectedArtistId ? "#fff" : "rgba(255,255,255,.45)",
                fontWeight: i === 0 && !selectedArtistId ? 600 : 400,
                transition: "all .2s",
              }}>
                <span style={{ fontSize: 17 }}>{item.icon}</span>{item.label}
              </button>
            ))}
          </nav>

          {/* Sidebar artist list */}
          <div style={{ flex: 1, overflow: "auto" }}>
            <p style={{ fontSize: 10, textTransform: "uppercase", letterSpacing: 1.5, color: "rgba(255,255,255,.25)", marginBottom: 12, paddingLeft: 14 }}>
              Артисти ({artists.length})
            </p>
            {artists.map(a => (
              <button key={a.id} onClick={() => setSelectedArtistId(a.id)} style={{
                display: "flex", alignItems: "center", gap: 10, width: "100%",
                padding: "8px 14px", borderRadius: 8, border: "none", cursor: "pointer",
                background: selectedArtistId === a.id ? "rgba(29,185,84,.1)" : "transparent",
                color: selectedArtistId === a.id ? "#fff" : "rgba(255,255,255,.5)",
                fontSize: 13, fontFamily: "'DM Sans',sans-serif", marginBottom: 2,
                textAlign: "left", transition: "all .2s",
              }}>
                <img src={a.avatar_url || `https://ui-avatars.com/api/?name=${a.name}&background=1DB954&color=fff&size=32`}
                  alt="" style={{ width: 28, height: 28, borderRadius: "50%", objectFit: "cover" }} />
                <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.name}</span>
                <span style={{ fontSize: 10, color: "#1DB954" }}>{a.progress}%</span>
              </button>
            ))}
          </div>

          {/* Stats */}
          <div style={{
            padding: "16px 14px", background: "rgba(29,185,84,.05)",
            borderRadius: 12, border: "1px solid rgba(29,185,84,.08)", marginTop: 16,
          }}>
            <p style={{ fontSize: 10, color: "rgba(255,255,255,.35)", textTransform: "uppercase", letterSpacing: 1 }}>
              Загальний прогрес
            </p>
            <p style={{ fontSize: 22, fontWeight: 700, color: "#1DB954", marginTop: 4 }}>
              {artists.length > 0 ? Math.round(artists.reduce((s,a) => s + a.progress, 0) / artists.length) : 0}%
            </p>
          </div>
        </aside>

        {/* ═══ MAIN ═══ */}
        <main style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}>
          {/* Header */}
          <header style={{
            padding: "20px 32px", display: "flex", alignItems: "center", gap: 16,
            borderBottom: "1px solid rgba(255,255,255,.04)",
            background: "rgba(10,10,10,.85)", backdropFilter: "blur(16px)",
          }}>
            {selectedArtistId && (
              <button onClick={() => { setSelectedArtistId(null); setArtistDetail(null); }} style={{
                background: "rgba(255,255,255,.06)", border: "none", color: "#fff",
                width: 34, height: 34, borderRadius: 10, cursor: "pointer", fontSize: 15,
                display: "flex", alignItems: "center", justifyContent: "center",
              }}>←</button>
            )}
            <div style={{ position: "relative", flex: 1, maxWidth: 360 }}>
              <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "rgba(255,255,255,.2)", fontSize: 14 }}>🔍</span>
              <input type="text" placeholder="Пошук артистів..."
                value={search} onChange={e => setSearch(e.target.value)}
                style={{
                  width: "100%", padding: "10px 14px 10px 36px", borderRadius: 12,
                  border: "1px solid rgba(255,255,255,.06)", background: "rgba(255,255,255,.04)",
                  color: "#fff", fontSize: 14, fontFamily: "'DM Sans',sans-serif", outline: "none",
                }}
              />
            </div>
            {error && (
              <div style={{ padding: "6px 14px", borderRadius: 8, background: "rgba(220,38,38,.12)", color: "#ef4444", fontSize: 12 }}>
                {error}
                <button onClick={() => setError(null)} style={{ marginLeft: 8, background: "none", border: "none", color: "#ef4444", cursor: "pointer" }}>×</button>
              </div>
            )}
          </header>

          {/* Content area */}
          <div style={{ flex: 1, overflow: "auto", padding: "28px 32px", paddingBottom: currentTrack ? 100 : 28 }}>
            {loading ? (
              <div style={{ textAlign: "center", padding: 60, color: "rgba(255,255,255,.3)" }}>
                <div style={{ fontSize: 32, marginBottom: 12 }}>🎵</div>
                Завантаження...
              </div>
            ) : !selectedArtistId ? (
              /* ═══ ARTIST GRID ═══ */
              <>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 24 }}>
                  <div>
                    <h2 style={{ fontSize: 22, fontWeight: 700 }}>Артисти</h2>
                    <p style={{ fontSize: 13, color: "rgba(255,255,255,.35)", marginTop: 4 }}>
                      {filteredArtists.length} артистів у бібліотеці
                    </p>
                  </div>
                  <Btn onClick={() => setShowAddArtist(true)}>+ Додати</Btn>
                </div>

                {filteredArtists.length === 0 ? (
                  <div style={{ textAlign: "center", padding: 60, color: "rgba(255,255,255,.25)" }}>
                    <div style={{ fontSize: 48, marginBottom: 16 }}>🎤</div>
                    <p>Поки що немає артистів</p>
                    <Btn onClick={() => setShowAddArtist(true)} style={{ marginTop: 16 }}>Додати першого артиста</Btn>
                  </div>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(150px,1fr))", gap: 28 }}>
                    {filteredArtists.map((a, i) => (
                      <div key={a.id} style={{
                        textAlign: "center", cursor: "pointer",
                        animation: `fadeUp .45s ease ${i * .06}s both`,
                        transition: "transform .25s",
                      }}
                        onClick={() => setSelectedArtistId(a.id)}
                        onMouseEnter={e => e.currentTarget.style.transform = "translateY(-4px)"}
                        onMouseLeave={e => e.currentTarget.style.transform = "translateY(0)"}
                      >
                        <ProgressCircle progress={a.progress}>
                          <img src={a.avatar_url || `https://ui-avatars.com/api/?name=${a.name}&background=1DB954&color=fff&size=200`}
                            alt={a.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                        </ProgressCircle>
                        <p style={{ marginTop: 12, fontSize: 13, fontWeight: 600 }}>{a.name}</p>
                        <p style={{ fontSize: 11, color: "#1DB954", marginTop: 3 }}>
                          {a.progress}% · {a.total_tracks} треків
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : artistDetail ? (
              /* ═══ ARTIST DETAIL ═══ */
              <>
                <div style={{
                  display: "flex", alignItems: "center", gap: 28, marginBottom: 36,
                  animation: "fadeUp .4s ease",
                }}>
                  <ProgressCircle progress={artistDetail.progress} size={140}>
                    <img src={artistDetail.avatar_url || `https://ui-avatars.com/api/?name=${artistDetail.name}&background=1DB954&color=fff&size=200`}
                      alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  </ProgressCircle>
                  <div style={{ flex: 1 }}>
                    <p style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: 2, color: "#1DB954", fontWeight: 600, marginBottom: 6 }}>Артист</p>
                    <h2 style={{ fontSize: 34, fontWeight: 700, fontFamily: "'Playfair Display',serif" }}>{artistDetail.name}</h2>
                    <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 12, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 13, color: "rgba(255,255,255,.4)" }}>{artistDetail.total_tracks} треків</span>
                      <div style={{
                        padding: "4px 12px", borderRadius: 20, background: "rgba(29,185,84,.12)",
                        border: "1px solid rgba(29,185,84,.2)", fontSize: 12, color: "#1DB954", fontWeight: 600,
                      }}>
                        {artistDetail.progress}% прослухано
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
                      <Btn onClick={() => setShowAddTrack(true)} style={{ fontSize: 12, padding: "8px 16px" }}>+ Додати трек</Btn>
                      <Btn variant="danger" onClick={() => handleDeleteArtist(artistDetail.id)}
                        style={{ fontSize: 12, padding: "8px 16px" }}>🗑 Видалити</Btn>
                    </div>
                  </div>
                </div>

                {/* Progress bar */}
                <div style={{
                  background: "rgba(255,255,255,.03)", borderRadius: 12, padding: "18px 22px",
                  marginBottom: 28, border: "1px solid rgba(255,255,255,.04)",
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                    <span style={{ fontSize: 12, color: "rgba(255,255,255,.4)" }}>Прогрес прослуховування</span>
                    <span style={{ fontSize: 12, color: "#1DB954", fontWeight: 600 }}>
                      {artistDetail.listened_tracks}/{artistDetail.total_tracks}
                    </span>
                  </div>
                  <div style={{ height: 4, borderRadius: 2, background: "rgba(255,255,255,.06)", overflow: "hidden" }}>
                    <div style={{
                      height: "100%", borderRadius: 2,
                      background: "linear-gradient(90deg,#1DB954,#1ed760)",
                      width: `${artistDetail.progress}%`, transition: "width .8s ease",
                    }} />
                  </div>
                </div>

                {/* Track list */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                  <h3 style={{ fontSize: 16, fontWeight: 600, color: "rgba(255,255,255,.7)" }}>Треки</h3>
                </div>

                {artistDetail.tracks.length === 0 ? (
                  <div style={{ textAlign: "center", padding: 40, color: "rgba(255,255,255,.25)" }}>
                    <p style={{ marginBottom: 12 }}>Немає треків</p>
                    <Btn onClick={() => setShowAddTrack(true)}>Завантажити перший трек</Btn>
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    {artistDetail.tracks.map((track, i) => {
                      const isCurrent = currentTrack?.track.id === track.id;
                      const isThisPlaying = isCurrent && isPlaying;
                      const hasAudio = !!track.audio_url;
                      return (
                        <div key={track.id} style={{
                          display: "flex", alignItems: "center", gap: 14,
                          padding: "12px 18px", borderRadius: 10,
                          background: isCurrent ? "rgba(29,185,84,.08)" : "rgba(255,255,255,.02)",
                          border: `1px solid ${isCurrent ? "rgba(29,185,84,.15)" : "transparent"}`,
                          cursor: hasAudio ? "pointer" : "default",
                          transition: "all .2s", animation: `slideIn .3s ease ${i*.05}s both`,
                          opacity: hasAudio ? 1 : 0.5,
                        }}
                          onClick={() => hasAudio && playTrack(track, artistDetail)}
                          onMouseEnter={e => { if (!isCurrent) e.currentTarget.style.background = "rgba(255,255,255,.04)"; }}
                          onMouseLeave={e => { if (!isCurrent) e.currentTarget.style.background = "rgba(255,255,255,.02)"; }}
                        >
                          <span style={{ width: 24, textAlign: "center", fontSize: 13,
                            color: isCurrent ? "#1DB954" : "rgba(255,255,255,.25)" }}>
                            {isThisPlaying ? <EqBars /> : i + 1}
                          </span>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <p style={{ fontSize: 14, fontWeight: isCurrent ? 600 : 500,
                              color: isCurrent ? "#1DB954" : "#fff",
                              overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                              {track.title}
                            </p>
                            <p style={{ fontSize: 11, color: "rgba(255,255,255,.3)", marginTop: 2 }}>
                              {track.album || "—"}
                            </p>
                          </div>

                          {/* Listened badge */}
                          {track.is_listened && (
                            <span style={{ fontSize: 10, color: "#1DB954", background: "rgba(29,185,84,.1)",
                              padding: "2px 8px", borderRadius: 10 }}>✓</span>
                          )}

                          {!hasAudio && (
                            <span style={{ fontSize: 10, color: "rgba(255,255,255,.3)", background: "rgba(255,255,255,.05)",
                              padding: "2px 8px", borderRadius: 10 }}>без аудіо</span>
                          )}

                          <span style={{ fontSize: 12, color: "rgba(255,255,255,.25)", fontVariantNumeric: "tabular-nums", minWidth: 40, textAlign: "right" }}>
                            {formatTime(track.duration_seconds)}
                          </span>

                          {hasAudio && (
                            <button onClick={e => { e.stopPropagation(); playTrack(track, artistDetail); }} style={{
                              width: 32, height: 32, borderRadius: "50%", border: "none", cursor: "pointer",
                              background: isThisPlaying ? "#1DB954" : "rgba(255,255,255,.06)",
                              color: isThisPlaying ? "#000" : "#fff", fontSize: 12,
                              display: "flex", alignItems: "center", justifyContent: "center",
                              transition: "all .2s", fontFamily: "'DM Sans',sans-serif",
                            }}>
                              {isThisPlaying ? "⏸" : "▶"}
                            </button>
                          )}

                          <button onClick={e => { e.stopPropagation(); handleDeleteTrack(track.id); }} style={{
                            width: 28, height: 28, borderRadius: 6, border: "none", cursor: "pointer",
                            background: "transparent", color: "rgba(255,255,255,.15)", fontSize: 14,
                            display: "flex", alignItems: "center", justifyContent: "center",
                            transition: "all .2s",
                          }}
                            onMouseEnter={e => { e.target.style.color = "#ef4444"; e.target.style.background = "rgba(220,38,38,.1)"; }}
                            onMouseLeave={e => { e.target.style.color = "rgba(255,255,255,.15)"; e.target.style.background = "transparent"; }}
                          >×</button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <div style={{ textAlign: "center", padding: 60, color: "rgba(255,255,255,.3)" }}>Завантаження...</div>
            )}
          </div>

          {/* ═══ BOTTOM PLAYER ═══ */}
          {currentTrack && (
            <div style={{
              position: "absolute", bottom: 0, left: 250, right: 0,
              padding: "0 32px", paddingBottom: 14, paddingTop: 10,
              background: "linear-gradient(180deg, rgba(15,15,15,.95), rgba(8,8,8,.98))",
              borderTop: "1px solid rgba(29,185,84,.1)",
              backdropFilter: "blur(20px)", animation: "fadeUp .3s ease",
              zIndex: 100,
            }}>
              {/* Seek bar */}
              <div onClick={seekTo} style={{
                height: 4, borderRadius: 2, background: "rgba(255,255,255,.06)",
                cursor: "pointer", marginBottom: 12, position: "relative",
              }}>
                <div style={{
                  height: "100%", borderRadius: 2,
                  background: "linear-gradient(90deg,#1DB954,#1ed760)",
                  width: `${duration > 0 ? (progress / duration) * 100 : 0}%`,
                  transition: "width .1s linear",
                }} />
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                <img src={currentTrack.artist?.avatar_url || ""} alt=""
                  style={{ width: 42, height: 42, borderRadius: 8, objectFit: "cover" }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontSize: 13, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {currentTrack.track.title}
                  </p>
                  <p style={{ fontSize: 11, color: "rgba(255,255,255,.4)" }}>{currentTrack.artist?.name}</p>
                </div>

                <span style={{ fontSize: 11, color: "rgba(255,255,255,.3)", fontVariantNumeric: "tabular-nums" }}>
                  {formatTime(progress)} / {formatTime(duration)}
                </span>

                {isPlaying && <EqBars />}

                <button onClick={togglePlay} style={{
                  width: 40, height: 40, borderRadius: "50%", border: "none",
                  background: "#1DB954", color: "#000", cursor: "pointer",
                  fontSize: 16, display: "flex", alignItems: "center", justifyContent: "center",
                  fontWeight: 700,
                }}>
                  {isPlaying ? "⏸" : "▶"}
                </button>

                {/* Volume */}
                <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 100 }}>
                  <span style={{ fontSize: 14 }}>{volume > 0.5 ? "🔊" : volume > 0 ? "🔉" : "🔇"}</span>
                  <input type="range" min="0" max="1" step="0.01" value={volume}
                    onChange={e => setVolume(parseFloat(e.target.value))}
                    style={{ flex: 1, cursor: "pointer" }} />
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* ═══ ADD ARTIST MODAL ═══ */}
      <Modal open={showAddArtist} onClose={() => setShowAddArtist(false)} title="Додати артиста">
        <Field label="Ім'я артиста *" placeholder="Наприклад: Travis Scott"
          value={newArtist.name} onChange={e => setNewArtist(p => ({...p, name: e.target.value}))} />
        <Field label="URL аватарки" placeholder="https://..."
          value={newArtist.avatar_url} onChange={e => setNewArtist(p => ({...p, avatar_url: e.target.value}))} />
        <div style={{ display: "flex", gap: 10, marginTop: 8 }}>
          <Btn onClick={handleAddArtist} style={{ flex: 1 }}>Додати</Btn>
          <Btn variant="ghost" onClick={() => setShowAddArtist(false)}>Скасувати</Btn>
        </div>
      </Modal>

      {/* ═══ ADD TRACK MODAL ═══ */}
      <Modal open={showAddTrack} onClose={() => { setShowAddTrack(false); setAudioFile(null); }} title="Додати трек">
        <Field label="Назва треку *" placeholder="Наприклад: HUMBLE."
          value={newTrack.title} onChange={e => setNewTrack(p => ({...p, title: e.target.value}))} />
        <Field label="Альбом" placeholder="Наприклад: DAMN."
          value={newTrack.album} onChange={e => setNewTrack(p => ({...p, album: e.target.value}))} />

        <div style={{ marginBottom: 20 }}>
          <label style={{ display: "block", fontSize: 12, color: "rgba(255,255,255,0.5)", marginBottom: 6, fontWeight: 500 }}>
            Аудіофайл (MP3, WAV, OGG, M4A, FLAC)
          </label>
          <input ref={fileInputRef} type="file" accept="audio/*"
            onChange={e => setAudioFile(e.target.files?.[0] || null)}
            style={{ display: "none" }}
          />
          <button onClick={() => fileInputRef.current?.click()} style={{
            width: "100%", padding: "14px", borderRadius: 10,
            border: "2px dashed rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.02)",
            color: audioFile ? "#1DB954" : "rgba(255,255,255,0.35)",
            cursor: "pointer", fontSize: 13, fontFamily: "'DM Sans',sans-serif",
            transition: "all .2s",
          }}>
            {audioFile ? `📁 ${audioFile.name}` : "🎵 Натисніть щоб вибрати файл"}
          </button>
        </div>

        <div style={{ display: "flex", gap: 10 }}>
          <Btn onClick={handleAddTrack} style={{ flex: 1 }}>Завантажити</Btn>
          <Btn variant="ghost" onClick={() => { setShowAddTrack(false); setAudioFile(null); }}>Скасувати</Btn>
        </div>
      </Modal>
    </>
  );
}
