from flask import jsonify, request
from requests import RequestException

from ai.weather import current
from ..security import auth_required
from ..extensions import limiter
from .ai import bp


@bp.post('/weather')
@auth_required
@limiter.limit('20 per minute')
def weather():
    data = request.get_json(silent=True) or {}
    try:
        lat, lon = float(data['lat']), float(data['lon'])
        if not (-90 <= lat <= 90 and -180 <= lon <= 180):
            raise ValueError
    except (TypeError, ValueError, KeyError, OverflowError):
        return jsonify(error='Select a valid location.'), 400
    try:
        return jsonify(current(lat, lon))
    except (RequestException, KeyError, ValueError, TypeError):
        return jsonify(error='Outdoor weather unavailable. Manual storage readings still work.'), 503
