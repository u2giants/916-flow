import type { Metadata } from "next";
import "./original-css/15v-4q9z0otkn.css";
import "./original-css/03_3v6xgq5k64.css";
import "./original-css/053k2husnozgh.css";
import "./original-css/0_4t6rx9wxlh9.css";
import "./original-css/0_eu_mioy-e44.css";
import "./original-css/0_znd_3hv1ams.css";
import "./original-css/0cxvcttfu2ixx.css";
import "./original-css/0ek133eftbub2.css";
import "./original-css/0fka-c_opx-70.css";
import "./original-css/0i16toj07zpp1.css";
import "./original-css/0il_ds5o7yxyg.css";
import "./original-css/0mj4loygyf7_3.css";
import "./original-css/0nex-zj82qkk7.css";
import "./original-css/0nomsofl2u26i.css";
import "./original-css/0rkejmclqgozs.css";
import "./original-css/0stww9qg19l6o.css";
import "./original-css/0twqfogih0h_n.css";
import "./original-css/0uwd2tp8dtv07.css";
import "./original-css/10wazc9-fnmyq.css";
import "./original-css/11jv8nbvb8gf-.css";
import "./original-css/11nq4wevwybhu.css";
import "./original-css/133hbxmj3z9z9.css";
import "./original-css/14zjkjfv5jagn.css";
import "./original-css/16-__lqu-ymco.css";
import "./original-css/1cyiclkpv0l2o.css";
import "./original-css/1lor5m54f6eog.css";
import "./original-css/1qorzn8wu-6c2.css";
import "./original-css/1rrf2742runw7.css";
import "./original-css/1s3u1dse7ygkd.css";
import "./original-css/1zecfxc6ff0jt.css";
import "./original-css/21amfdtf5wc5j.css";
import "./original-css/21twsoyge6h48.css";
import "./original-css/23m6a5p96e4gp.css";
import "./original-css/26ckznxyv-7w7.css";
import "./original-css/2bftx3ufuxbmh.css";
import "./original-css/2buoiiyiq8ry0.css";
import "./original-css/2dz06adds54j7.css";
import "./original-css/2ilx8c8bpqtep.css";
import "./original-css/2otezv6i-rpsr.css";
import "./original-css/2rm_5c54v1lyt.css";
import "./original-css/2xqwa4lx4dfxq.css";
import "./original-css/2zri4n7tjae02.css";
import "./original-css/3-6w_9t-axlwg.css";
import "./original-css/3a9wlzz--gev-.css";
import "./original-css/3ifinr89bfg34.css";
import "./original-css/3m6fbeyc_1r5m.css";
import "./original-css/3rr2byv_nsjhx.css";
import "./original-css/3uttlmpr_tp34.css";
import "./original-css/3v9r2t57pd-zy.css";
import "./original-css/3zc_pct8ir6ud.css";
import "./original-css/401-1-xw5l-z1.css";
import "./original-css/41t15zlpgwznt.css";
import "./original-css/43_sbm-injbhv.css";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { getCurrentProject, listProjects } from "@/lib/project";

export const metadata: Metadata = { title: "HomeBuild" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [current, projects] = await Promise.all([getCurrentProject(), listProjects()]);
  return (
    <html lang="en">
      <body>
        <AppShell
          projectName={current?.shortName || current?.name || null}
          currentId={current?.id ?? null}
          projects={projects.map((p) => ({ id: p.id, name: p.shortName || p.name }))}
        >
          {children}
        </AppShell>
      </body>
    </html>
  );
}
