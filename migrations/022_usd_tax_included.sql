-- prices are now USD with tax included: the old 25/45/75 before tax plus 20% (the highest common VAT/GST rate), so the shop pays exactly what it sees
UPDATE plan_prices SET currency='USD',monthly=CASE plan WHEN 'starter' THEN 30 WHEN 'growth' THEN 54 ELSE 90 END WHERE grp='INTL';
