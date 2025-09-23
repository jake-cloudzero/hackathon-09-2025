export const getOrgID = (): string => {
	return process.env.ORGANIZATION_ID!.trim();
};

export const getOrgIDSnowflake = (): string => {
	return getOrgID().replaceAll("-", "_").toUpperCase();
};
