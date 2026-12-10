// Password recovery routes, limited to five attempts per minute per address and path.
const { Router } = require('express');
const auth = require('../controllers/authController');

const r = Router(), attempts = new Map();
const limited = (req, res, next) => {
    const now = Date.now(), key = req.ip + '|' + req.path, history = (attempts.get(key) || []).filter(t => now - t < 60000);
    if (history.length >= 5)
        return res.status(429).json({ message: 'Please wait a minute before trying again' });
    history.push(now);
    attempts.set(key, history);
    for (const [k, v] of attempts)
        if (v.every(t => now - t > 60000))
            attempts.delete(k);
    next();
};
r.post('/auth/forgot-password', limited, auth.forgotPassword);
r.post('/auth/reset-password', limited, auth.resetPassword);
module.exports = r;
