import { useState, useEffect, useRef } from 'react';

// Вспомогательные функции для IndexedDB (Скачивание)
const DB_NAME = 'MusicNeoDB';
const STORE_NAME = 'offline_songs';

const openDB = () => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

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
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();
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

// Форматирование времени (120 -> 2:00)
const formatTime = (seconds) => {
  if (isNaN(seconds)) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s < 10 ? '0' : ''}${s}`;
};

export default function App() {
  const [activeTab, setActiveTab] = useState('home'); // 'home' | 'playlist'
  const [query, setQuery] = useState('');
  const [songs, setSongs] = useState([]);
  const [offlineSongs, setOfflineSongs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [current, setCurrent] = useState(null);
  const [playing, setPlaying] = useState(false);
  
  // Состояние плеера
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const audioRef = useRef(null);

  // Загружаем скачанные песни при старте
  useEffect(() => {
    getFromDB().then(setOfflineSongs).catch(console.error);
  }, []);

  // Поиск в iTunes
  const searchMusic = async (searchQuery) => {
    if (!searchQuery.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(searchQuery)}&media=music&limit=25`);
      const data = await res.json();
      const formatted = (data.results || []).map(item => ({
        id: item.trackId,
        title: item.trackName,
        artist: item.artistName,
        cover: item.artworkUrl100?.replace('100x100', '400x400'),
        audioUrl: item.previewUrl,
      }));
      setSongs(formatted);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Запуск трека
  const playSong = (song) => {
    setCurrent(song);
    setPlaying(true);
    if (audioRef.current) {
      audioRef.current.src = song.audioUrl;
      audioRef.current.play().catch(e => console.log(e));
    }
  };

  // Скачивание трека
  const downloadSong = async (song) => {
    if (offlineSongs.find(s => s.id === song.id)) return; // Уже скачано
    try {
      // Скачиваем аудио как Blob
      const response = await fetch(song.audioUrl);
      const blob = await response.blob();
      
      // Создаем локальную ссылку на файл
      const localUrl = URL.createObjectURL(blob);
      
      const offlineSong = { ...song, audioUrl: localUrl, isOffline: true };
      await saveToDB(offlineSong);
      setOfflineSongs(prev => [...prev, offlineSong]);
      
      alert(`Песня "${song.title}" скачана!`);
    } catch (err) {
      console.error(err);
      alert('Ошибка при скачивании (возможно, CORS блокирует запрос).');
    }
  };

  // Удаление из скачанных
  const removeOffline = async (id) => {
    await deleteFromDB(id);
    setOfflineSongs(prev => prev.filter(s => s.id !== id));
    if (current?.id === id) {
      setCurrent(null);
      setPlaying(false);
    }
  };

  // Управление плеером
  const togglePlay = () => {
    if (!audioRef.current || !current) return;
    if (playing) audioRef.current.pause();
    else audioRef.current.play().catch(e => console.log(e));
    setPlaying(!playing);
  };

  const handleTimeUpdate = () => {
    if (audioRef.current) {
      setCurrentTime(audioRef.current.currentTime);
    }
  };

  const handleLoadedMetadata = () => {
    if (audioRef.current) {
      setDuration(audioRef.current.duration);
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
    if (audioRef.current) {
      audioRef.current.currentTime += seconds;
    }
  };

  return (
    <div className="app">
      <header className="header">
        <div className="logo">
          <span className="logo-neo">NEO</span>
          <span className="logo-text">Music</span>
        </div>
        
        {/* Вкладки */}
        <div className="main-tabs">
          <button className={`main-tab ${activeTab === 'home' ? 'active' : ''}`} onClick={() => setActiveTab('home')}>🏠 Главная</button>
          <button className={`main-tab ${activeTab === 'playlist' ? 'active' : ''}`} onClick={() => setActiveTab('playlist')}>📁 Плейлист</button>
        </div>

        {activeTab === 'home' && (
          <>
            <div className="search">
              <span className="search-icon">🔍</span>
              <input 
                value={query} 
                onChange={(e) => setQuery(e.target.value)} 
                onKeyDown={(e) => e.key === 'Enter' && searchMusic(query)}
                placeholder="Введи название и нажми Enter..." 
              />
            </div>
          </>
        )}
      </header>

      {activeTab === 'home' && (
        <main className="grid">
          {loading && <div className="empty">⏳ Загрузка...</div>}
          {!loading && songs.length === 0 && <div className="empty">🎵 Введи название песни</div>}
          
          {songs.map((s) => (
            <article key={s.id} className={`card ${current?.id === s.id ? 'playing' : ''}`}>
              <div className="cover" onClick={() => playSong(s)}>
                {s.cover ? <img src={s.cover} alt={s.title} style={{width:'100%', height:'100%', objectFit:'cover'}} /> : <span>🎵</span>}
              </div>
              <div className="card-info">
                <div className="card-title">{s.title}</div>
                <div className="card-artist">{s.artist}</div>
              </div>
              <div className="card-actions">
                <button className="action-btn play-btn" onClick={() => playSong(s)}>▶️</button>
                <button className="action-btn" onClick={() => downloadSong(s)}>⬇️</button>
              </div>
            </article>
          ))}
        </main>
      )}

      {activeTab === 'playlist' && (
        <main className="grid">
          {offlineSongs.length === 0 && <div className="empty">Здесь пока пусто. Скачай песни на главной!</div>}
          {offlineSongs.map((s) => (
            <article key={s.id} className={`card ${current?.id === s.id ? 'playing' : ''}`}>
              <div className="cover" onClick={() => playSong(s)}>
                {s.cover ? <img src={s.cover} alt={s.title} style={{width:'100%', height:'100%', objectFit:'cover'}} /> : <span>🎵</span>}
                <span className="badge" style={{background: '#00e5ff', color: '#000'}}>Offline</span>
              </div>
              <div className="card-info">
                <div className="card-title">{s.title}</div>
                <div className="card-artist">{s.artist}</div>
              </div>
              <div className="card-actions">
                <button className="action-btn play-btn" onClick={() => playSong(s)}>▶️</button>
                <button className="action-btn" onClick={() => removeOffline(s.id)}>🗑️</button>
              </div>
            </article>
          ))}
        </main>
      )}

      {/* Новый плеер */}
      {current && (
        <div className="player">
          <div className="player-top">
            <div className="player-cover">
               {current.cover ? <img src={current.cover} alt="" style={{width:'100%', height:'100%', borderRadius:'8px'}} /> : '🎵'}
            </div>
            <div className="player-info">
              <div className="player-title">{current.title}</div>
              <div className="player-artist">{current.artist}</div>
            </div>
            <div className="player-controls">
              <button className="ctrl-btn" onClick={() => skip(-10)}>⏪ 10</button>
              <button className="ctrl-btn play" onClick={togglePlay}>{playing ? '⏸️' : '▶️'}</button>
              <button className="ctrl-btn" onClick={() => skip(10)}>10 ⏩</button>
            </div>
          </div>
          
          {/* Прогресс-бар и таймер */}
          <div className="progress-container">
            <span className="time">{formatTime(currentTime)}</span>
            <input 
              type="range" 
              className="seek-slider" 
              min="0" 
              max={duration || 0} 
              value={currentTime} 
              onChange={handleSeek}
            />
            <span className="time">{formatTime(duration)}</span>
          </div>

          <audio 
            ref={audioRef} 
            onTimeUpdate={handleTimeUpdate} 
            onLoadedMetadata={handleLoadedMetadata}
            onEnded={() => setPlaying(false)}
          />
        </div>
      )}
    </div>
  );
}
