const express = require('express');
const cors = require('cors');
const app = express();

app.use(cors());

app.get('/search', async (req, res) => {
  try {
    const query = req.query.q;
    if (!query) return res.json({ data: [] });

    // Запрос к Deezer (серверу можно, он не в браузере)
    const response = await fetch(`https://api.deezer.com/search?q=${encodeURIComponent(query)}`);
    const data = await response.json();
    
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: 'Ошибка поиска' });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
