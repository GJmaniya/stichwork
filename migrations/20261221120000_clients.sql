ALTER TABLE stitchworks.owner DROP CONSTRAINT owner_id_check;
ALTER TABLE stitchworks.shop_profile DROP CONSTRAINT shop_profile_id_check;
CREATE UNIQUE INDEX client_username ON stitchworks.owner(username);
ALTER TABLE stitchworks.sales_documents ADD COLUMN client_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE stitchworks.sales_documents DROP CONSTRAINT sales_documents_pkey;
ALTER TABLE stitchworks.sales_documents ADD PRIMARY KEY (client_id,id);
ALTER TABLE stitchworks.web_sessions ADD COLUMN client_id INTEGER NOT NULL DEFAULT 1;
