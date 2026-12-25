-- The Business plan, for shops above the Pro plan's monthly sales volume.
ALTER TABLE merchants
    DROP CONSTRAINT merchants_plan_check,
    ADD CONSTRAINT merchants_plan_check CHECK (plan IN ('free', 'pro', 'business'));
