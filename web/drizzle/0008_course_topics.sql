-- Courses need a topic, and the example seed doesn't run in production.
INSERT INTO "categories" ("slug", "name") VALUES
	('development', 'Development'),
	('design', 'Design'),
	('data', 'Data'),
	('infrastructure', 'Infrastructure')
ON CONFLICT DO NOTHING;
