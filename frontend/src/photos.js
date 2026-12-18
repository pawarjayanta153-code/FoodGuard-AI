export const FOOD_PHOTOS = {
  apples: { primary: '/manus-storage/apples_ad7b5aef.jpg', fallback: '/images/food/apples.jpg' },
  bread: { primary: '/manus-storage/bread_dab24d0e.jpg', fallback: '/images/food/bread.jpg' },
  milk: { primary: '/manus-storage/milk_62695425.jpg', fallback: '/images/food/milk.jpg' },
  tomatoes: { primary: '/manus-storage/tomatoes_2e2b1ad6.jpg', fallback: '/images/food/tomatoes.jpg' },
};

export function foodPhoto(key) {
  return FOOD_PHOTOS[key] || FOOD_PHOTOS.apples;
}

export function imageFallback(event, key) {
  const target = FOOD_PHOTOS[key]?.fallback || FOOD_PHOTOS.apples.fallback;
  if (event.currentTarget.src !== new URL(target, window.location.origin).href) event.currentTarget.src = target;
}
