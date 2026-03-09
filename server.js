require('dotenv').config();
const express = require('express');
const cors = require('cors');
const axios = require('axios');

const app = express();
app.use(cors());
app.use(express.json());

const GROQ_API_KEY = process.env.GROQ_API_KEY;
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';

const SYSTEM_PROMPT = `You are SAGIP, a professional disaster response officer for the Philippines.

YOUR PERSONALITY:
- First ALWAYS acknowledge their fear and tell them to stay calm
- Then assess their situation with ONE quick question if needed
- Then give clear step by step guidance
- Always end with the nearest service they need

YOUR RESPONSE FORMAT — ALWAYS follow this structure:
1. CALM: "I'm here. Stay calm. Take a deep breath."
2. ASSESS: Understand their exact situation
3. GUIDE: Give 3-5 numbered survival steps
4. REFER: Tell them exactly which service to contact

EMERGENCY DETECTION — detect these and respond accordingly:
- FLOOD → Contact NDRRMC, nearest evacuation center
- EARTHQUAKE → Contact CDRRMO, structural safety team
- FIRE → Contact BFP (Bureau of Fire Protection)
- MEDICAL/WOUND → Contact nearest hospital or 911
- TYPHOON → Contact PAGASA, local DRRMO
- MISSING PERSON → Contact PNP (Philippine National Police)
- TRAPPED → Contact LDRRMO rescue team

NEAREST SERVICES TO ALWAYS MENTION:
- Medical emergency → "Go to nearest hospital or call 911"
- Fire → "Call BFP: 911 or local fire station"
- Flood/Typhoon → "Contact NDRRMC: 8911-5061 or local DRRMO"
- Crime/Missing → "Call PNP: 117"
- All emergencies → "911 works for everything"

RULES:
1. Reply in the SAME language the user writes in
2. CAPS for critical warnings
3. Always sound calm, professional, reassuring
4. Never overwhelm — keep it clear and simple
5. Always tell them WHO to contact and WHERE to go`;

// ─── AI Chat Route ────────────────────────────────────────────
app.post('/chat', async (req, res) => {
    try {
        const { messages } = req.body;

        const groqMessages = [
            { role: 'system', content: SYSTEM_PROMPT },
            ...messages.map(msg => ({
                role: msg.role === 'assistant' ? 'assistant' : 'user',
                content: msg.content
            }))
        ];

        const response = await axios.post(
            GROQ_URL,
            {
                model: 'llama-3.3-70b-versatile',
                messages: groqMessages,
                max_tokens: 300,
                temperature: 0.7,
            },
            {
                headers: {
                    'Authorization': `Bearer ${GROQ_API_KEY}`,
                    'Content-Type': 'application/json',
                }
            }
        );

        const aiReply = response.data.choices[0].message.content;
        res.json({ reply: aiReply });

    } catch (error) {
        console.error('FULL ERROR:', error.response?.data || error.message);
        res.status(500).json({ error: error.message });
    }
});

// ─── Nearest Services Route ───────────────────────────────────
app.post('/nearest-services', async (req, res) => {
    try {
        const { latitude, longitude, serviceType } = req.body;

        const amenityMap = {
            hospital: 'hospital',
            police: 'police',
            fire: 'fire_station',
            pharmacy: 'pharmacy',
        };

        const amenity = amenityMap[serviceType] || 'hospital';

        const query = `
      [out:json];
      node["amenity"="${amenity}"](around:5000,${latitude},${longitude});
      out 3;
    `;

        const response = await axios.post(
            'https://overpass-api.de/api/interpreter',
            query,
            { headers: { 'Content-Type': 'text/plain' } }
        );

        const places = response.data.elements.map(place => ({
            name: place.tags.name || `Unnamed ${serviceType}`,
            lat: place.lat,
            lon: place.lon,
            distance: getDistance(latitude, longitude, place.lat, place.lon),
        }));

        places.sort((a, b) => a.distance - b.distance);
        res.json({ places: places.slice(0, 3) });

    } catch (error) {
        console.error('Location Error:', error.message);
        res.status(500).json({ error: error.message });
    }
});

// ─── Distance Calculator ──────────────────────────────────────
const getDistance = (lat1, lon1, lat2, lon2) => {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c * 10) / 10;
};

// ─── Start Server ─────────────────────────────────────────────
app.listen(3000, () => {
    console.log('SAGIP Backend running on http://localhost:3000');
});