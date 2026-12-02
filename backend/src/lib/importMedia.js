export function matchesMediaCode(filename, code) {
 const norm=value=>String(value).toLowerCase().replace(/\s+/g,'');
 const needle=norm(code).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 if(!needle)return false;
 return new RegExp('(^|[^a-z0-9])'+needle+'(?=$|[^a-z0-9])','i').test(norm(filename));
}
