-- Adds the public provider comparison table to databases created from an earlier baseline.
CREATE TABLE IF NOT EXISTS public_demo (
	scenario VARCHAR NOT NULL,
	space VARCHAR NOT NULL,
	published BOOLEAN NOT NULL,
	next_run INTEGER NOT NULL,
	result JSON,
	PRIMARY KEY (scenario)
);
