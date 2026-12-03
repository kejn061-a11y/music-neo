import { useState, useEffect, useRef } from 'react';

// --- Работа с IndexedDB для скачивания ---
const DB_NAME = 'MusicNeoDB';
const STORE_NAME = 'offline_songs';

const openDB = () => new Promise((resolve, reject) => {
  const request = indexedDB.open(DB_NAME, 1);
  request.onupgradeneeded = (e) => {
    if (!e.target.result.objectStoreNames.contains(STORE_NAME)) {
      e.target.result.createObjectStore(STORE_NAME, { keyPath: 'id' });
    }
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

const saveToDB = async (song) => {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(song);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
};

const getFromDB = async () => {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const request = tx.objectStore(STORE_NAME).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

const deleteFromDB = async (id) => {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
};

const formatTime = (sec) => {
  if (isNaN(sec)) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
};

export default function App() {
  const [activeTab, setActiveTab] = useState('home');
  const [query, setQuery] = useState('');
  const [songs, setSongs] = useState([]);
  const [offlineSongs, setOfflineSongs] = useState([]);
  const [loading, setLoading] = useState(false);
  
  const [current, setCurrent] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  
  // Счётчик прослушиваний
  const [playCounts, setPlayCounts] = useState(() => {
    return JSON.parse(localStorage.getItem('neo-playcounts') || '{}');
  });

  const audioRef = useRef(null);

  useEffect(() => {
    getFromDB().then(setOfflineSongs).catch(console.error);
  }, []);

  // ПОИСК ЧЕРЕЗ DEEZER API (Вместо iTunes)
  const searchMusic = async (searchQuery) => {
    if (!searchQuery.trim()) return;
    setLoading(true);
    try {
      // Ищем через прокси для Deezer, чтобы обойти CORS
      const proxyUrl = `https://corsproxy.io/?${encodeURIComponent(`https://api.deezer.com/search?q=${encodeURIComponent(searchQuery)}`)}`;
      const res = await fetch(proxyUrl);
      const data = await res.json();
      
      const formatted = (data.data || []).map(item => ({
        id: String(item.id),
        title: item.title,
        artist: item.artist.name,
        cover: item.album.cover_xl,
        audioUrl: item.preview, // Ссылка на mp3 файл
      }));
      setSongs(formatted);
    } catch (err) {
      console.error(err);
      alert('Ошибка поиска. Проверьте интернет.');
    } finally {
      setLoading(false);
    }
  };

  // ФУНКЦИЯ ПЛЕЕРА (Исправлено двойное нажатие)
  const playSong = (song) => {
    if (!audioRef.current) return;
    
    // Если песня уже играет, ставим на паузу/плей
    if (current?.id === song.id) {
      togglePlay();
      return;
    }

    setCurrent(song);
    setPlaying(true);
    audioRef.current.src = song.audioUrl;
    
    // Небольшая задержка, чтобы WebView успел загрузить src
    setTimeout(() => {
      audioRef.current.play().catch(e => console.log('Play error:', e));
    }, 100);
  };

  // СКАЧИВАНИЕ (Deezer отдает реальные MP3)
  const downloadSong = async (song) => {
    if (offlineSongs.find(s => s.id === song.id)) return alert('Уже скачано!');
    try {
      const response = await fetch(song.audioUrl);
      const blob = await response.blob();
      
      // Создаем локальную ссылку на файл
      const localUrl = URL.createObjectURL(blob);
      const offlineSong = { ...song, audioUrl: localUrl, isOffline: true };
      
      await saveToDB(offlineSong);
      setOfflineSongs(prev => [...prev, offlineSong]);
      alert(`"${song.title}" добавлена в плейлист!`);
    } catch (err) {
      console.error(err);
      alert('Ошибка при скачивании.');
    }
  };

  const removeOffline = async (id) => {
    await deleteFromDB(id);
    setOfflineSongs(prev => prev.filter(s => s.id !== id));
    if (current?.id === id) {
      setCurrent(null);
      setPlaying(false);
      audioRef.current.pause();
    }
  };

  const togglePlay = () => {
    if (!audioRef.current || !current) return;
    if (playing) {
      audioRef.current.pause();
      setPlaying(false);
    } else {
      audioRef.current.play().catch(e => console.log(e));
      setPlaying(true);
    }
  };

  const handleTimeUpdate = () => {
    if (audioRef.current) setCurrentTime(audioRef.current.currentTime);
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current) setDuration(audioRef.current.duration);
  };

  const handleEnded = () => {
    setPlaying(false);
    if (current) {
      const newCounts = { ...playCounts, [current.id]: (playCounts[current.id] || 0) + 1 };
      setPlayCounts(newCounts);
      localStorage.setItem('neo-playcounts', JSON.stringify(newCounts));
    }
  };

  const handleSeek = (e) => {
    const time = Number(e.target.value);
    if (audioRef.current) {
      audioRef.current.currentTime = time;
      setCurrentTime(time);
    }
  };

  const skip = (seconds) => {
    if (audioRef.current) audioRef.current.currentTime += seconds;
  };

  return (
    <div className="app">
      <div className="top-tabs">
        <button className={`top-tab ${activeTab === 'home' ? 'active' : ''}`} onClick={() => setActiveTab('home')}>
          🏠 Главная
        </button>
        <button className={`top-tab ${activeTab === 'playlist' ? 'active' : ''}`} onClick={() => setActiveTab('playlist')}>
          📁 Плейлист
        </button>
      </div>

      <header className="header">
        <div className="logo">
          <span className="logo-neo">NEO</span>
          <span className="logo-text">Music</span>
        </div>
        
        {activeTab === 'home' && (
          <div className="search">
            <span className="search-icon">🔍</span>
            <input 
              value={query} 
              onChange={(e) => setQuery(e.target.value)} 
              onKeyDown={(e) => e.key === 'Enter' && searchMusic(query)}
              placeholder="Введи название и нажми Enter..." 
            />
          </div>
        )}
      </header>

      {activeTab === 'home' && (
        <main className="grid">
          {loading && <div className="empty">⏳ Загрузка...</div>}
          {!loading && songs.length === 0 && <div className="empty">🎵 Введи название песни</div>}
          
          {songs.map((s) => (
            // Главный клик по карточке запускает песню
            <article key={s.id} className={`card ${current?.id === s.id ? 'playing' : ''}`} onClick={() => playSong(s)}>
              <div className="cover">
                {s.cover ? <img src={s.cover} alt={s.title} /> : <span className="cover-emoji">🎵</span>}
                {playCounts[s.id] > 0 && <span className="badge">▶ {playCounts[s.id]}</span>}
              </div>
              <div className="card-info">
                <div className="card-title">{s.title}</div>
                <div className="card-artist">{s.artist}</div>
              </div>
              <div className="card-actions" onClick={(e) => e.stopPropagation()}> {/* Останавливаем клик, чтобы кнопки работали отдельно */}
                <button className="action-btn play-btn" onClick={() => playSong(s)}>
                  {current?.id === s.id && playing ? '⏸️' : '▶️'}
                </button>
                <button className="action-btn download-btn" onClick={() => downloadSong(s)}>⬇️</button>
              </div>
            </article>
          ))}
        </main>
      )}

      {activeTab === 'playlist' && (
        <main className="grid">
          {offlineSongs.length === 0 && <div className="empty">Здесь пока пусто. Скачай песни на главной!</div>}
          {offlineSongs.map((s) => (
            <article key={s.id} className={`card ${current?.id === s.id ? 'playing' : ''}`} onClick={() => playSong(s)}>
              <div className="cover">
                {s.cover ? <img src={s.cover} alt={s.title} /> : <span className="cover-emoji">🎵</span>}
                <span className="badge" style={{borderColor: '#ff3366', color: '#ff3366'}}>Offline</span>
              </div>
              <div className="card-info">
                <div className="card-title">{s.title}</div>
                <div className="card-artist">{s.artist}</div>
              </div>
              <div className="card-actions" onClick={(e) => e.stopPropagation()}>
                <button className="action-btn play-btn" onClick={() => playSong(s)}>
                  {current?.id === s.id && playing ? '⏸️' : '▶️'}
                </button>
                <button className="action-btn delete-btn" onClick={() => removeOffline(s.id)}>🗑️</button>
              </div>
            </article>
          ))}
        </main>
      )}

      {current && (
        <div className="player">
          <div className="player-top">
            <div className="player-cover">
               {current.cover ? <img src={current.cover} alt="" /> : '🎵'}
            </div>
            <div className="player-info">
              <div className="player-title">{current.title}</div>
              <div className="player-artist">{current.artist}</div>
            </div>
            <div className="player-controls">
              <button className="ctrl-btn" onClick={() => skip(-10)}>⏪</button>
              <button className="ctrl-btn play" onClick={togglePlay}>{playing ? '⏸️' : '▶️'}</button>
              <button className="ctrl-btn" onClick={() => skip(10)}>⏩</button>
            </div>
          </div>
          
          <div className="progress-container">
            <span className="time">{formatTime(currentTime)}</span>
            <input 
              type="range" className="seek-slider" min="0" max={duration || 0} value={currentTime} onChange={handleSeek}
            />
            <span className="time">{formatTime(duration)}</span>
          </div>

          <audio 
            ref={audioRef} 
            onTimeUpdate={handleTimeUpdate} 
            onLoadedMetadata={handleLoadedMetadata}
            onEnded={handleEnded}
          />
        </div>
      )}
    </div>
  );
}
