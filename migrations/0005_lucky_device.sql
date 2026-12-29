-- What kind of device won, like "iPhone". Never who it was. Empty for codes won before this.
ALTER TABLE lucky_codes ADD COLUMN device TEXT NOT NULL DEFAULT '';
