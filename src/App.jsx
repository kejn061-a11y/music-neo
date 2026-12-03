import { useState, useEffect, useRef } from 'react';

// Форматирование прослушиваний (для iTunes это не просмотры, но мы оставим стиль)
const formatViews = (v) => {
  if (!v) return '0';
  if (v >= 1000000) return (v / 1000000).toFixed(1) + 'M';
  if (v >= 1000) return Math.round(v / 1000) + 'K';
  return v;
};

export default function App() {
  const [query, setQuery] = useState('');
  const [songs, setSongs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [liked, setLiked] = useState(() => {
    try { return JSON.parse(localStorage.getItem('neo-liked') || '[]'); }
    catch { return []; }
  });
  
  const [current, setCurrent] = useState(null);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef(null);

  // Сохраняем лайки
  useEffect(() => {
    localStorage.setItem('neo-liked', JSON.stringify(liked));
  }, [liked]);

  // Функция поиска в iTunes
  const searchMusic = async (searchQuery) => {
    if (!searchQuery.trim()) return;
    setLoading(true);
    try {
      // Ищем через наш прокси
      const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(searchQuery)}&media=music&limit=25`);
      const data = await res.json();
      
      // Преобразуем ответ iTunes в наш формат
      const formattedSongs = (data.results || []).map(item => ({
        id: item.trackId,
        title: item.trackName,
        artist: item.artistName,
        cover: item.artworkUrl100?.replace('100x100', '400x400'), // Берём обложку большего размера
        audioUrl: item.previewUrl, // 30-секундное превью
        views: 0 // У iTunes нет просмотров, оставим 0
      }));

      setSongs(formattedSongs);
    } catch (err) {
      console.error('Ошибка поиска:', err);
    } finally {
      setLoading(false);
    }
  };

  // Поиск при нажатии Enter
  const handleKeyDown = (e) => {
    if (e.key === 'Enter') searchMusic(query);
  };

  // Запуск трека
  const playSong = (song) => {
    setCurrent(song);
    setPlaying(true);
    if (audioRef.current) {
      audioRef.current.src = song.audioUrl;
      audioRef.current.play().catch(e => console.log('Ошибка воспроизведения:', e));
    }
  };

  // Пауза / Воспроизведение
  const togglePlay = () => {
    if (!audioRef.current || !current) return;
    if (playing) {
      audioRef.current.pause();
    } else {
      audioRef.current.play().catch(e => console.log(e));
    }
    setPlaying(!playing);
  };

  // Следим за окончанием трека
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onEnded = () => setPlaying(false);
    audio.addEventListener('ended', onEnded);
    return () => audio.removeEventListener('ended', onEnded);
  }, []);

  return (
    <div className="app">
      <header className="header">
        <div className="logo">
          <span className="logo-neo">NEO</span>
          <span className="logo-text">Music</span>
        </div>
        <p className="tagline">Музыка, которая тебя понимает</p>
        
        <div className="search">
          <span className="search-icon">🔍</span>
          <input 
            value={query} 
            onChange={(e) => setQuery(e.target.value)} 
            onKeyDown={handleKeyDown}
            placeholder="Введи название и нажми Enter..." 
          />
          <button className="clear-btn" onClick={() => { setQuery(''); setSongs([]); }}>✕</button>
        </div>
        <div className="neo-hint">⚡ Введи название и нажми Enter для поиска в интернете</div>
      </header>

      <h2 className="section-title">
        {loading ? '⏳ Ищем в интернете...' : songs.length > 0 ? `🔍 Результаты поиска` : '🔥 Попробуй найти свой трек'}
      </h2>

      <main className="grid">
        {loading && <div className="empty"><div className="empty-emoji">⏳</div><p>Загрузка...</p></div>}
        
        {!loading && songs.length === 0 && (
          <div className="empty">
            <div className="empty-emoji">🎵</div>
            <p>Введи название песни или исполнителя</p>
            <p className="empty-sub">Например: "Linkin Park" или "Дельтарун"</p>
          </div>
        )}

        {songs.map((s) => (
          <article key={s.id} className={`card ${current?.id === s.id ? 'playing' : ''}`} onClick={() => playSong(s)}>
            <div className="cover">
              {s.cover ? (
                <img src={s.cover} alt={s.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              ) : (
                <span className="cover-emoji">🎵</span>
              )}
              <span className="badge">{formatViews(s.views)} ▶</span>
            </div>
            <div className="card-info">
              <div className="card-title">{s.title}</div>
              <div className="card-artist">{s.artist}</div>
            </div>
            <button 
              className={`like-btn ${liked.includes(s.id) ? 'liked' : ''}`} 
              onClick={(e) => { 
                e.stopPropagation(); 
                setLiked(prev => prev.includes(s.id) ? prev.filter(x => x !== s.id) : [...prev, s.id]); 
              }}
            >
              {liked.includes(s.id) ? '❤️' : '🤍'}
            </button>
          </article>
        ))}
      </main>

      {/* Плеер */}
      {current && (
        <div className="player">
          <div className="player-cover">
            {current.cover ? <img src={current.cover} alt="" style={{ width: '100%', height: '100%', borderRadius: '10px', objectFit: 'cover' }} /> : '🎵'}
          </div>
          <div className="player-info">
            <div className="player-title">{current.title}</div>
            <div className="player-artist">{current.artist}</div>
          </div>
          <div className="player-controls">
            <button 
              className={`ctrl-btn ${liked.includes(current.id) ? 'liked' : ''}`} 
              onClick={() => setLiked(prev => prev.includes(current.id) ? prev.filter(x => x !== current.id) : [...prev, current.id])}
            >
              {liked.includes(current.id) ? '❤️' : '🤍'}
            </button>
            <button className="ctrl-btn play" onClick={togglePlay}>
              {playing ? '⏸️' : '▶️'}
            </button>
          </div>
          {/* Скрытый аудио-тег для проигрывания */}
          <audio ref={audioRef} />
        </div>
      )}
    </div>
  );
}
