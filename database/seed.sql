-- Safe reference seed: add missing built-in categories only.
-- Optional authenticated demo account and inventory are created via `python -m backend.seed_demo --allow-demo-seed`.
INSERT IGNORE INTO food_categories (name, slug, is_active, sort_order) VALUES
('Fruits', 'fruits', TRUE, 0),
('Vegetables', 'vegetables', TRUE, 1),
('Dairy', 'dairy', TRUE, 2),
('Meat', 'meat', TRUE, 3),
('Seafood', 'seafood', TRUE, 4),
('Bakery', 'bakery', TRUE, 5),
('Beverages', 'beverages', TRUE, 6),
('Grains', 'grains', TRUE, 7),
('Frozen Food', 'frozen-food', TRUE, 8),
('Cooked Food', 'cooked-food', TRUE, 9),
('Other', 'other', TRUE, 10);
