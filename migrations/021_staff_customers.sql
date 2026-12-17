-- staff access, like Mimo's "Scanner only" / "Scanner and workspace": off = counter only (as before), on = counter + the Customers page
alter table shop_staff add column if not exists can_customers boolean not null default false;
