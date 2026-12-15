-- one price list for every country: USD before tax, shown converted into the visitor's currency (rates fetched daily by the app)
DELETE FROM plan_prices WHERE grp='IN';
UPDATE plan_prices SET currency='USD',monthly=CASE plan WHEN 'starter' THEN 30 WHEN 'growth' THEN 50 ELSE 100 END WHERE grp='INTL';
