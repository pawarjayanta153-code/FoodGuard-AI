from datetime import date, timedelta
import pytest
from ai.predictor import predict_expiry
from ai.vision import analyze_visible_cues
from backend.tests.test_api import app,client,headers,register,add_food,image_upload


def estimate(name="सफरचंद", **kwargs):
    data = dict(food_name=name, storage_type="Room Temperature",category="Fruits",purchase_date="2026-12-17")
    return predict_expiry({**data,**kwargs}, date(2026,12,17))


def test_apple():
    assert estimate()["estimated_remaining_days_range"] == [21,21]
    assert 'after-opening' in estimate(opening_date="2026-12-17")['explanation']
    assert estimate(storage_temperature_c=33)["estimated_expiry_date"] is None
    assert estimate(storage_type='Refrigerator', storage_temperature_c=4)["estimated_remaining_days_range"] == [28,42]


@pytest.mark.parametrize('extra',[dict(initial_condition="Spoiled"),dict(manufacturer_expiry_date="2026-12-16"),
                                  dict(purchase_date="2026-12-18"),dict(opening_date="2026-12-18")])
def test_suppress(extra):
    r = estimate(**extra)
    assert r['estimated_expiry_date'] is None and r['freshness_score'] is None


def test_guidance():
    r = estimate("आंबा", initial_condition="Mature green", harvest_date="2026-12-16")
    assert r['engine']=='india_nhb' and r['estimated_remaining_days_range']==[3,9]
    assert estimate("लीची",harvest_date="2026-12-17")['estimated_remaining_days_range']==[2,3]
    assert estimate("पपई",storage_temperature_c=11,storage_humidity=87,harvest_date="2026-12-17")['estimated_remaining_days_range']==[7,21]
    assert estimate("lychee")['estimated_expiry_date'] is None
    assert estimate("mango", initial_condition="Mature green",harvest_date="2026-12-18")['estimated_expiry_date'] is None


def test_weather_and_inventory(client,monkeypatch):
    _,token=register(client)
    h=headers(token)
    monkeypatch.setattr('backend.routes.weather.current',lambda a,b:dict(celsius=29,humidity=82))
    assert client.post('/api/ai/weather',json=dict(lat=19,lon=73),headers=h).json['humidity']==82
    assert client.post('/api/ai/weather',json=dict(lat=99,lon=73),headers=h).status_code==400
    item=add_food(client,token,name='लिची',storage_type='Room Temperature', storage_temperature_c='22')
    r=client.post('/api/ai/predict-expiry',json=dict(food_item_id=item['id'],harvest_date=str(date.today())),headers=h)
    assert r.json['prediction']['engine']=='india_nhb'
    assert client.put('/api/food/'+item['id'],json={'purchase_date':str(date.today()+timedelta(days=2))},headers=h).status_code==400
    assert client.put('/api/food/'+item['id'],json={'initial_condition':'Spoiled'},headers=h).json['item']['estimated_expiry_date'] is None
