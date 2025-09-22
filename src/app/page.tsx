import { getOrganizations } from "@/actions/get_orgs";

export default async function Home() {
  const orgs = await getOrganizations();

  return (
    <div className="p-8">
      <ul>
        {orgs.map((item) => (
          <li className="p-4" key={item.ORGANIZATION_ID}>
            <p>ORG ID: {item.ORGANIZATION_ID}</p>
            <p>NAME: {item.NAME}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
