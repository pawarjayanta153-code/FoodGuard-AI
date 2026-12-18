import math
import requests


def current(lat, lon):
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise ValueError('Invalid coordinates')
    res = requests.get('https://api.open-meteo.com/v1/forecast', params={
        'latitude':round(lat,2),'longitude':round(lon,2),
        'current':'temperature_2m,relative_humidity_2m'},timeout=(3,5))
    res.raise_for_status()
    data = res.json()['current']
    t, rh = float(data['temperature_2m']), float(data['relative_humidity_2m'])
    if not math.isfinite(t) or not 0 <= rh <= 100:
        raise ValueError('Missing weather')
    return dict(celsius=t, humidity=rh, utc=data['time']+'Z')
