CREATE TABLE software_setups (
	equipment_id VARCHAR(32) NOT NULL,
	version INTEGER NOT NULL,
	environment VARCHAR NOT NULL,
	python_version VARCHAR NOT NULL,
	packages JSON NOT NULL,
	verified_at DATETIME NOT NULL,
	id VARCHAR(32) NOT NULL,
	PRIMARY KEY (id),
	UNIQUE (equipment_id, version),
	FOREIGN KEY(equipment_id) REFERENCES equipment (id)
);

CREATE TABLE outcome_software_setups (
	outcome_id VARCHAR(32) NOT NULL,
	setup_id VARCHAR(32) NOT NULL,
	PRIMARY KEY (outcome_id),
	FOREIGN KEY(outcome_id) REFERENCES outcomes (id),
	FOREIGN KEY(setup_id) REFERENCES software_setups (id)
);
