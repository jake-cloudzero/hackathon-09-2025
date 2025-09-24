export const orgIdToSnowflake = (orgID: string): string => {
	return orgID.replaceAll("-", "_").toUpperCase();
};

export const snowflakeOrgIDToNormal = (snowflakeOrgID: string): string => {
	return snowflakeOrgID.replaceAll("_", "-").toLowerCase();
};
