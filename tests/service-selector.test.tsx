import { describe, expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
if (typeof window === "undefined") Object.assign(globalThis, { window: { location: { origin: "http://localhost" } } });
const { TooltipProvider } = await import("../src/components/ui/tooltip");
const { ServiceSelector, customEndpointValid } = await import("../src/components/service-selector");
const { EnvEditor, applyRequired } = await import("../src/components/service-controls");
const { OperationForm } = await import("../src/components/service-operations");
const endpoint = "database.default.internal:3306";
const choice = { id: "db", name: "database", endpoint, runtime: "mariadb", runtime_label: "MariaDB", state: "stopped" };
function client(value = endpoint, selected: typeof choice | null = choice) {
 const qc = new QueryClient({defaultOptions:{queries:{retry:false,staleTime:Infinity}}});
 qc.setQueryData(["service-options","ns","net","app","mariadb","",value], {pages:[{items:[choice],page:1,has_more:false,selected}],pageParams:[1]});
 qc.setQueryData(["service-selector-source","app"],{id:"app",namespace:"ns",network:"net"});return qc;
}
function render(node: any, qc=client()) {return renderToStaticMarkup(createElement(QueryClientProvider,{client:qc},createElement(TooltipProvider,{},node)));}
describe("service selectors",()=>{
 test("offers custom mode inside the selector and renders external prefills as an input",()=>{
  const normal=render(createElement(ServiceSelector,{serviceId:"app",value:"",onChange:()=>{}}));
  expect(normal).toContain('Advanced - Use custom endpoint</option>');
  const custom=render(createElement(ServiceSelector,{namespace:"ns",network:"",value:"db.example.com:3306",onChange:()=>{}}));
  expect(custom).toContain('<input');expect(custom).toContain('value="db.example.com:3306"');expect(custom).toContain('Choose a service instead');expect(custom).not.toContain('<select');expect(custom).not.toContain('Choose a private network');
 });
 test("validates hostname, IPv4 and bracketed IPv6 endpoints",()=>{
  for(const value of ["db:3306","db.example.com:5432","192.0.2.1:3306","[2001:db8::1]:3306"]) expect(customEndpointValid(value)).toBe(true);
  for(const value of ["http://db:3306","db:0","db:65536","db:03306","db:3306/path","[bad]:3306","user@db:3306"]) expect(customEndpointValid(value)).toBe(false);
 });
 test("shows private endpoint and stopped state with a scalar choice value",()=>{
  const html=render(createElement(ServiceSelector,{serviceId:"app",runtime:"mariadb",value:endpoint,onChange:()=>{}}));
  expect(html).toContain(`value="${endpoint}"`);expect(html).toContain("database · database.default.internal:3306 · stopped");expect(html).not.toContain('type="service"');
 });
 test("keeps a stale value visible instead of selecting a replacement",()=>{
  const stale="removed.default.internal:3306";const html=render(createElement(ServiceSelector,{serviceId:"app",runtime:"mariadb",value:stale,onChange:()=>{}}),client(stale,null));
  expect(html).toContain(stale);expect(html).toContain("This selection is unavailable");expect(html).toContain('aria-invalid="true"');
 });
 test("explains a missing private network",()=>{
  const html=render(createElement(ServiceSelector,{namespace:"ns",network:"",value:"",onChange:()=>{}}));expect(html).toContain("Choose a private network");
 });
 test("required environment metadata preserves the selector without touching password behavior",()=>{
  const rows=applyRequired([],{WORDPRESS_DB_HOST:{type:"service",runtime:"mariadb",secret:false},WORDPRESS_DB_PASSWORD:{secret:true}});
  expect(rows[0].type).toBe("service");expect(rows[0].runtime).toBe("mariadb");expect(rows[1].secret).toBe(true);
  const html=render(createElement(EnvEditor,{rows:rows.map(r=>r.type==="service"?{...r,value:endpoint}:r),onChange:()=>{},namespace:"ns",network:"net",serviceId:"app"}));expect(html).toContain("<select");expect(html).toContain('type="password"');
 });
 test("RPC forms reuse the selector, including dialog presentation",()=>{
  for(const presentation of ["card","dialog"] as const){const html=render(createElement(OperationForm,{serviceId:"app",operationKey:"check",operation:{title:"Check database",fields:{database:{type:"service",runtime:"mariadb",label:"Database",required:true}}},version:"v",digest:"hash",available:true,reason:"",presentation}));expect(html).toContain("<select");expect(html).not.toContain('type="service"');}
 });
 test("a manual database upgrade has one submit button and no input fields",()=>{
  const html=render(createElement(OperationForm,{serviceId:"app",operationKey:"database.upgrade",operation:{title:"Upgrade database",submit_label:"Upgrade database",fields:{}},version:"v",digest:"hash",available:true,reason:""}));
  expect(html.match(/type="submit"/g)).toHaveLength(1);expect(html).not.toContain("<input");expect(html).not.toContain("<select");
 });

});
