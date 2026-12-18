import React, { useState } from 'react';
import { CloudSun } from 'lucide-react';
import { api } from '../api.js';

const places = {
  Pune:[18.52,73.86], Mumbai:[19.08,72.88], Nagpur:[21.15,79.09],
  Nashik:[20,73.79], Kolhapur:[16.7,74.24], Solapur:[17.66,75.91],
  'Chhatrapati Sambhajinagar':[19.88,75.34], Delhi:[28.61,77.21],
  Bengaluru:[12.97,77.59], Hyderabad:[17.39,78.49], Chennai:[13.08,80.27],
  Kolkata:[22.57,88.36], Ahmedabad:[23.02,72.57], Jaipur:[26.91,75.79]
};

export default function WeatherCard() {
  const [place,setPlace] = useState('Pune');
  const [data,setData] = useState(null);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  async function load() {
    setBusy(true); setData(null); setError('');
    try {
      const [lat,lon] = places[place] || await new Promise((ok,fail) => {
        if (!navigator.geolocation) return fail();
        navigator.geolocation.getCurrentPosition(({coords})=>ok([coords.latitude,coords.longitude]),fail,{timeout:8000});
      });
      setData(await api('/api/ai/weather',{method:'POST',body:{lat:+lat.toFixed(2),lon:+lon.toFixed(2)}}));
    } catch (e) { setError(e?.message || 'Location needs HTTPS or localhost. Choose a city instead.'); }
    finally { setBusy(false); }
  }
  return <section className="weather-card">
    <div className="weather-line"><CloudSun size={22}/><strong>Outdoor conditions</strong>
      <select aria-label="Weather location" disabled={busy} value={place} onChange={e=>{setPlace(e.target.value);setData(null);setError('');}}>
        {[...Object.keys(places),'Use device location'].map(city=><option key={city}>{city}</option>)}
      </select>
      <button className="button button-primary button-small" type="button" disabled={busy} onClick={load}>{busy?'Checking…':'Get weather'}</button>
    </div>
    <div aria-live="polite">{data && <p><strong>{data.celsius} °C · {data.humidity}% humidity</strong> · {new Date(data.utc).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST</p>}{error && <p>{error}</p>}</div>
    <small>On request, approximate coordinates go to <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>. Outdoor readings do not measure food storage or change dates.</small>
  </section>;
}
