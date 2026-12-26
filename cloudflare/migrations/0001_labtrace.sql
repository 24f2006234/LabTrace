CREATE TABLE lt_revision (id INTEGER PRIMARY KEY CHECK(id = 1), revision INTEGER NOT NULL CHECK(revision >= 0));

INSERT INTO lt_revision VALUES (1, 0);

CREATE TABLE laboratories (
	organisation_id VARCHAR NOT NULL,
	name VARCHAR NOT NULL,
	building VARCHAR NOT NULL,
	floor VARCHAR NOT NULL,
	description VARCHAR NOT NULL,
	id VARCHAR(32) NOT NULL,
	PRIMARY KEY (id)
);

CREATE INDEX ix_laboratories_organisation_id ON laboratories (organisation_id);

CREATE TABLE public_demo (
	scenario VARCHAR NOT NULL,
	space VARCHAR NOT NULL,
	published BOOLEAN NOT NULL,
	next_run INTEGER NOT NULL,
	result JSON,
	PRIMARY KEY (scenario)
);

CREATE TABLE users (
	name VARCHAR NOT NULL,
	username VARCHAR NOT NULL,
	password_hash VARCHAR NOT NULL,
	role VARCHAR NOT NULL,
	organisation_id VARCHAR NOT NULL,
	id VARCHAR(32) NOT NULL,
	PRIMARY KEY (id),
	UNIQUE (username)
);

CREATE INDEX ix_users_organisation_id ON users (organisation_id);

CREATE TABLE account_settings (
	user_id VARCHAR(32) NOT NULL,
	active BOOLEAN NOT NULL,
	lab_id VARCHAR(32),
	mute BOOLEAN NOT NULL,
	private BOOLEAN NOT NULL,
	read_ids JSON NOT NULL,
	PRIMARY KEY (user_id),
	FOREIGN KEY(user_id) REFERENCES users (id),
	FOREIGN KEY(lab_id) REFERENCES laboratories (id)
);

CREATE TABLE equipment (
	laboratory_id VARCHAR(32) NOT NULL,
	asset_code VARCHAR NOT NULL,
	name VARCHAR NOT NULL,
	equipment_type VARCHAR NOT NULL,
	manufacturer VARCHAR NOT NULL,
	model VARCHAR NOT NULL,
	operating_system VARCHAR NOT NULL,
	specifications JSON NOT NULL,
	status VARCHAR NOT NULL,
	position INTEGER NOT NULL,
	id VARCHAR(32) NOT NULL,
	PRIMARY KEY (id),
	UNIQUE (laboratory_id, asset_code),
	FOREIGN KEY(laboratory_id) REFERENCES laboratories (id)
);

CREATE INDEX ix_equipment_laboratory_id ON equipment (laboratory_id);

CREATE TABLE lab_layouts (
	lab_id VARCHAR(32) NOT NULL,
	supervisor VARCHAR(32),
	cols INTEGER NOT NULL,
	archived BOOLEAN NOT NULL,
	PRIMARY KEY (lab_id),
	FOREIGN KEY(lab_id) REFERENCES laboratories (id),
	FOREIGN KEY(supervisor) REFERENCES users (id)
);

CREATE TABLE login_sessions (
	token_hash VARCHAR NOT NULL,
	user_id VARCHAR(32) NOT NULL,
	expires_at DATETIME NOT NULL,
	PRIMARY KEY (token_hash),
	FOREIGN KEY(user_id) REFERENCES users (id)
);

CREATE TABLE archived_assets (
	equipment_id VARCHAR(32) NOT NULL,
	PRIMARY KEY (equipment_id),
	FOREIGN KEY(equipment_id) REFERENCES equipment (id)
);

CREATE TABLE incidents (
	equipment_id VARCHAR(32) NOT NULL,
	user_id VARCHAR(32) NOT NULL,
	symptoms VARCHAR NOT NULL,
	category VARCHAR NOT NULL,
	severity VARCHAR NOT NULL,
	status VARCHAR NOT NULL,
	created_at DATETIME NOT NULL,
	resolved_at DATETIME,
	id VARCHAR(32) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(equipment_id) REFERENCES equipment (id),
	FOREIGN KEY(user_id) REFERENCES users (id)
);

CREATE INDEX ix_incidents_equipment_id ON incidents (equipment_id);

CREATE TABLE work_orders (
	equipment_id VARCHAR(32) NOT NULL,
	technician_id VARCHAR(32) NOT NULL,
	date VARCHAR NOT NULL,
	status VARCHAR NOT NULL,
	note VARCHAR NOT NULL,
	updated_at DATETIME NOT NULL,
	id VARCHAR(32) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(equipment_id) REFERENCES equipment (id),
	FOREIGN KEY(technician_id) REFERENCES users (id)
);

CREATE INDEX ix_work_orders_equipment_id ON work_orders (equipment_id);

CREATE TABLE incident_activity (
	incident_id VARCHAR(32) NOT NULL,
	user_id VARCHAR(32) NOT NULL,
	text VARCHAR NOT NULL,
	evidence JSON,
	created_at DATETIME NOT NULL,
	id VARCHAR(32) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(incident_id) REFERENCES incidents (id),
	FOREIGN KEY(user_id) REFERENCES users (id)
);

CREATE INDEX ix_incident_activity_incident_id ON incident_activity (incident_id);

CREATE TABLE incident_details (
	incident_id VARCHAR(32) NOT NULL,
	technician_id VARCHAR(32),
	details JSON NOT NULL,
	PRIMARY KEY (incident_id),
	FOREIGN KEY(incident_id) REFERENCES incidents (id),
	FOREIGN KEY(technician_id) REFERENCES users (id)
);

CREATE TABLE troubleshooting_sessions (
	incident_id VARCHAR(32) NOT NULL,
	user_id VARCHAR(32) NOT NULL,
	memory_enabled BOOLEAN NOT NULL,
	workflow JSON NOT NULL,
	state VARCHAR NOT NULL,
	created_at DATETIME NOT NULL,
	completed_at DATETIME,
	id VARCHAR(32) NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(incident_id) REFERENCES incidents (id),
	FOREIGN KEY(user_id) REFERENCES users (id)
);

CREATE INDEX ix_troubleshooting_sessions_incident_id ON troubleshooting_sessions (incident_id);

CREATE TABLE outcomes (
	session_id VARCHAR(32) NOT NULL,
	action_id VARCHAR NOT NULL,
	action VARCHAR NOT NULL,
	result VARCHAR NOT NULL,
	feedback VARCHAR NOT NULL,
	verification VARCHAR NOT NULL,
	created_at DATETIME NOT NULL,
	id VARCHAR(32) NOT NULL,
	PRIMARY KEY (id),
	UNIQUE (session_id, action_id),
	FOREIGN KEY(session_id) REFERENCES troubleshooting_sessions (id)
);

CREATE INDEX ix_outcomes_session_id ON outcomes (session_id);

CREATE TABLE memory_events (
	equipment_id VARCHAR(32) NOT NULL,
	incident_id VARCHAR(32) NOT NULL,
	outcome_id VARCHAR(32) NOT NULL,
	scope VARCHAR NOT NULL,
	source_id VARCHAR,
	status VARCHAR NOT NULL,
	created_at DATETIME NOT NULL,
	id VARCHAR(32) NOT NULL,
	PRIMARY KEY (id),
	UNIQUE (outcome_id, scope),
	FOREIGN KEY(equipment_id) REFERENCES equipment (id),
	FOREIGN KEY(incident_id) REFERENCES incidents (id),
	FOREIGN KEY(outcome_id) REFERENCES outcomes (id)
);

CREATE INDEX ix_memory_events_equipment_id ON memory_events (equipment_id);
