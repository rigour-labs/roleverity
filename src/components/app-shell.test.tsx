import { cleanup,render,screen } from "@testing-library/react";
import { afterEach,describe,expect,it,vi } from "vitest";
import { AppShell } from "./app-shell";

vi.mock("next/navigation",()=>({usePathname:()=>"/"}));
vi.mock("@clerk/nextjs",()=>({useClerk:()=>({signOut:vi.fn()})}));
vi.mock("@/components/theme-control",()=>({QuickThemeToggle:()=>null}));
afterEach(cleanup);

const user={name:"Admin User"};
const baseAccount={plan:null,features:[]};

describe("workspace navigation",()=>{
  it("shows platform administration on desktop and mobile for admins",()=>{
    render(<AppShell user={user} account={{...baseAccount,role:"platform_admin"}}><div>Content</div></AppShell>);
    expect(screen.getByRole("link",{name:"Admin overview"})).toHaveAttribute("href","/admin");
    expect(screen.getByRole("link",{name:"Crawlers & APIs"})).toHaveAttribute("href","/admin/sources");
    expect(screen.getByRole("link",{name:"Platform settings"})).toHaveAttribute("href","/admin/settings");
    expect(screen.getByRole("link",{name:"Admin"})).toHaveAttribute("href","/admin");
  });

  it("does not expose platform administration to ordinary users",()=>{
    render(<AppShell user={user} account={{...baseAccount,role:"user"}}><div>Content</div></AppShell>);
    expect(screen.queryByRole("link",{name:"Admin overview"})).not.toBeInTheDocument();
    expect(screen.queryByRole("link",{name:"Crawlers & APIs"})).not.toBeInTheDocument();
    expect(screen.queryByRole("link",{name:"Platform settings"})).not.toBeInTheDocument();
    expect(screen.queryByRole("link",{name:"Admin"})).not.toBeInTheDocument();
  });

  it("shows the paid plan without changing the candidate navigation",()=>{
    render(<AppShell user={user} account={{plan:"pro",features:["agent-discovery"],role:"user"}}><div>Content</div></AppShell>);
    expect(screen.getAllByText("Pro plan")).toHaveLength(2);
    expect(screen.getAllByRole("link",{name:"Opportunities"})).toHaveLength(2);
    expect(screen.queryByRole("link",{name:"Admin"})).not.toBeInTheDocument();
  });
});
