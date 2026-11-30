import {getChatGPTUser} from './chatgpt-auth'; import Dashboard from './dashboard';
export const dynamic='force-dynamic';
export default async function Page(){const u=await getChatGPTUser();return <Dashboard user={u?{name:u.displayName,email:u.email}:null}/>;}