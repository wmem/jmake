#define _GNU_SOURCE
#include <sys/types.h>
#include <sys/stat.h>
#include <sys/wait.h>
#include <sys/file.h>
#include <sys/prctl.h>
#include <poll.h>
#include <fcntl.h>
#include <unistd.h>
#include <signal.h>
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <limits.h>
#include <time.h>

/* One installed binary: per-action argv runner and request lock/subreaper.
 * Specs are NUL-delimited, immutable, private files; no shell decoding occurs. */
static volatile sig_atomic_t stopped;
static void stop(int sig) { (void)sig; stopped=1; }
static void die(const char *s) { perror(s); exit(65); }
static char **readspec(const char *path) {
 FILE *f=fopen(path,"rb"); if(!f) die(path);
 if(fseek(f,0,SEEK_END)) die("seek");
 long n=ftell(f); rewind(f);
 if(n<=0 || n>64*1024*1024) die("spec size");
 char *b=calloc((size_t)n+1,1); if(!b) die("alloc");
 if(fread(b,1,(size_t)n,f)!=(size_t)n || b[n-1]) die("spec data");
 fclose(f);
 size_t count=0; for(long i=0;i<n;i++) if(!b[i]) count++;
 char **v=calloc(count+1,sizeof(char*)); if(!v) die("alloc");
 size_t j=0; for(long i=0;i<n;) {v[j++]=b+i; i+=(long)strlen(b+i)+1;} return v;
}
static int waitcode(int s) {return WIFEXITED(s)?WEXITSTATUS(s):WIFSIGNALED(s)?128+WTERMSIG(s):1;}
static int regular(const char *p) { struct stat st; return !lstat(p,&st) && S_ISREG(st.st_mode); }
/* Ninja's GCC parser splits literal single quotes. Parse GCC Make escaping here
 * and use Ninja's line-based dependency protocol with the original paths. */
static int dependency_token(const char *token,const char *cwd,const char *id) {
 char absolute[PATH_MAX];
 if(token[0]=='/') {
  if(strlen(token)>=sizeof absolute) return 0;
  strcpy(absolute,token);
 } else if(snprintf(absolute,sizeof absolute,"%s/%s",cwd,token)>=(int)sizeof absolute) return 0;
 /* realpath normalizes relative components to the same identity as the graph. */
 char *canonical=realpath(absolute,NULL);
 if(!canonical) {fprintf(stderr,"unreadable declared dependency: %s\n",absolute);return 0;}
 if(strchr(canonical,'\n')||strchr(canonical,'\r')) {free(canonical);return 0;}
 printf("JMAKE_DEP_%s: %s\n",id,canonical);free(canonical);return 1;
}
static int emit_dependencies(const char *path,const char *cwd,const char *id) {
 FILE *f=fopen(path,"rb");if(!f) return 0;
 if(fseek(f,0,SEEK_END)) {fclose(f);return 0;}
 long length=ftell(f);rewind(f);
 if(length<1||length>64*1024*1024) {fclose(f);return 0;}
 char *data=malloc((size_t)length+1),*token=malloc((size_t)length+1);
 if(!data||!token) die("depfile allocation");
 int valid=fread(data,1,(size_t)length,f)==(size_t)length&&!ferror(f);
 if(valid&&memchr(data,0,(size_t)length)) valid=0;
 fclose(f);data[length]=0;
 size_t used=0;int dependencies=0,target=0,rules=0;
 for(long i=0;valid&&i<=length;i++) {
  int c=(unsigned char)data[i];
  if(c=='\\') {
   if(i+1>=length) {valid=0;break;}
   int next=(unsigned char)data[i+1];
   if(next=='\\') {
    long end=i;while(end<length&&data[end]=='\\')end++;
    if(end<length&&(data[end]==' '||data[end]=='\t')) {
     long count=end-i;
     for(long slash=0;slash<count/2;slash++)token[used++]='\\';
     if(count%2) {token[used++]=data[end];i=end;} else i=end-1;
     continue;
    }
   }
   if(next=='\n') {i++;continue;}
   if(next=='\r'&&i+2<length&&data[i+2]=='\n') {i+=2;continue;}
   if(next==' '||next=='\t'||next=='#'||next==':') {token[used++]=(char)next;i++;continue;}
   /* GCC preserves ordinary literal backslashes; only whitespace escapes strip. */
   token[used++]='\\';continue;
  }
  if(c=='$'&&i+1<length&&data[i+1]=='$') {token[used++]='$';i++;continue;}
  if(c==':'&&!dependencies&&(i+1==length||data[i+1]==' '||data[i+1]=='\t'||data[i+1]=='\n'||data[i+1]=='\r')) {
   if(!target&&!used) {valid=0;break;}
   used=0;dependencies=1;rules++;continue;
  }
  if(c=='#') {while(i<length&&data[i]!='\n')i++;c='\n';}
  if(!c||c==' '||c=='\t'||c=='\r'||c=='\n') {
   if(used) {token[used]=0;if(dependencies)valid=dependency_token(token,cwd,id);else target=1;used=0;}
   if(c=='\n'||!c) {if(target&&!dependencies)valid=0;dependencies=0;target=0;}
   continue;
  }
  token[used++]=(char)c;
 }
 free(data);free(token);fflush(stdout);return valid&&rules>0;
}
static int safe_parent(const char *p) {
 char b[PATH_MAX]; if(strlen(p)>=sizeof b || p[0]!='/') return 0; strcpy(b,p);
 for(char *c=b+1;*c;c++) if(*c=='/') { *c=0; struct stat s;
  if(lstat(b,&s) || !S_ISDIR(s.st_mode)) return 0;
  *c='/'; }
 return 1;
}
static int edge(const char *state,const char *spec,const char *id) {
 if(strspn(id,"0123456789abcdef")!=strlen(id) || strlen(id)!=24) return 64;
 char pending[PATH_MAX], confirmed[PATH_MAX], cancel[PATH_MAX];
 snprintf(pending,sizeof pending,"%s/pending/%s",state,id);
 snprintf(confirmed,sizeof confirmed,"%s/confirmed/%s",state,id);
 snprintf(cancel,sizeof cancel,"%s/cancel",state);
 if(!access(cancel,F_OK)) return 130;
 char **v=readspec(spec); int k=0, n=atoi(v[k++]); char **outputs=v+k; k+=n;
 char *depfile=v[k++],*cwd=v[k++]; int envn=atoi(v[k++]); char **env=v+k; k+=envn;
 char **argv=v+k; if(!*argv || n<1) return 64;
 for(int i=0;i<n;i++) if(!safe_parent(outputs[i])) {fprintf(stderr,"unsafe output parent: %s\n",outputs[i]); return 65;}
 if(*depfile&&!safe_parent(depfile)) {fprintf(stderr,"unsafe depfile parent: %s\n",depfile);return 65;}
 /* pending contains the exact old output group and survives every error. */
 if(link(spec,pending)) {perror("register pending (recover first)"); return 65;}
 if(unlink(confirmed) && errno!=ENOENT) die("unconfirm");
 if(*depfile&&unlink(depfile)&&errno!=ENOENT) die("remove old depfile");
 pid_t child=fork(); if(child<0) die("fork");
 if(!child) {prctl(PR_SET_PDEATHSIG,SIGKILL); if(getppid()==1) _exit(130);
  if(chdir(cwd)) die(cwd);
  for(int i=0;i<envn;i++) {char *eq=strchr(env[i],'='); if(!eq) _exit(64); *eq=0; if(setenv(env[i],eq+1,1)) die("setenv");}
  execvp(argv[0],argv); perror(argv[0]); _exit(127); }
 int status; while(waitpid(child,&status,0)<0) if(errno!=EINTR) die("wait");
 int code=waitcode(status); if(code) return code;
 for(int i=0;i<n;i++) if(!safe_parent(outputs[i]) || !regular(outputs[i])) {fprintf(stderr,"missing regular output: %s\n",outputs[i]); return 65;}
 if(*depfile && (!safe_parent(depfile)||!regular(depfile)||!emit_dependencies(depfile,cwd,id))) {fprintf(stderr,"missing or invalid GCC depfile: %s\n",depfile); return 65;}
 if(rename(pending,confirmed)) die("confirm");
 return 0;
}
static int children(pid_t *p,size_t cap) {
 char path[100]; snprintf(path,sizeof path,"/proc/self/task/%d/children",getpid());
 FILE *f=fopen(path,"r"); if(!f) die("proc children"); int n=0; long id;
 while(n<(int)cap && fscanf(f,"%ld",&id)==1) p[n++]=(pid_t)id;
 fclose(f); return n;
}
static void drain(void) {pid_t p[4096]; for(;;) {int n=children(p,4096); if(!n) break;
 for(int i=0;i<n;i++) kill(p[i],SIGKILL);
 for(int i=0;i<n;i++) while(waitpid(p[i],NULL,0)<0 && errno==EINTR) {} }}
static void reap_orphans(pid_t keep) {
 pid_t p[4096];int n=children(p,4096);for(int i=0;i<n;i++) if(p[i]!=keep) {kill(p[i],SIGKILL);while(waitpid(p[i],NULL,0)<0&&errno==EINTR) {}}
}
static int holder(const char *path,pid_t parent) {
 signal(SIGINT,stop); signal(SIGTERM,stop); signal(SIGPIPE,SIG_IGN);
 if(prctl(PR_SET_CHILD_SUBREAPER,1) || prctl(PR_SET_PDEATHSIG,SIGTERM)) die("prctl");
 if(getppid()!=parent) return 130;
 int fd=open(path,O_CREAT|O_RDWR|O_CLOEXEC|O_NOFOLLOW,0600); if(fd<0) die("lock");
 while(flock(fd,LOCK_EX|LOCK_NB)) {if(errno!=EWOULDBLOCK&&errno!=EINTR) die("flock"); if(stopped) return 130; struct timespec t={0,10000000}; nanosleep(&t,NULL);}
 puts("READY"); fflush(stdout); pid_t child=0; int closing=0; char line[PATH_MAX+32]; size_t len=0;
 while(!closing&&!stopped) {
  struct pollfd p={.fd=STDIN_FILENO,.events=POLLIN|POLLHUP}; int r=poll(&p,1,10);
  if(r>0&&(p.revents&(POLLIN|POLLHUP))) {char c; ssize_t n=read(0,&c,1); if(n<=0) {closing=1;break;}
   if(c!='\n') {if(len+1>=sizeof line) {closing=1;break;} line[len++]=c;}
   else {line[len]=0;len=0;
    if(!strcmp(line,"CANCEL")) {if(child) {kill(-child,SIGINT); kill(child,SIGINT);} stopped=1;}
    else if(!strcmp(line,"CLOSE")) closing=1;
    else if(!strncmp(line,"RUN ",4)&&!child) {char **argv=readspec(line+4); child=fork(); if(child<0) die("fork");
     if(!child) {setsid(); prctl(PR_SET_PDEATHSIG,SIGKILL); dup2(2,1); execvp(argv[0],argv); perror(argv[0]); _exit(127);}}
    else {fprintf(stderr,"invalid guardian request\n");closing=1;}
   }
  }
  if(child) {reap_orphans(child);int status; pid_t done=waitpid(child,&status,WNOHANG); if(done==child) {child=0;drain();printf("DONE %d\n",waitcode(status));fflush(stdout);}}
 }
 if(child) {kill(-child,SIGKILL);kill(child,SIGKILL);} drain(); close(fd); return stopped?130:0;
}
int main(int argc,char **argv) {
 if(argc>=3&&!strcmp(argv[1],"--stamp")) {
  for(int i=3;i<argc;i++) if(!regular(argv[i])) {fprintf(stderr,"missing instance output: %s\n",argv[i]);return 65;}
  int fd=open(argv[2],O_CREAT|O_WRONLY|O_TRUNC|O_NOFOLLOW,0600);if(fd<0) die("stamp");close(fd);return 0;
 }
 if(argc==5&&!strcmp(argv[1],"--edge")) return edge(argv[2],argv[3],argv[4]);
 if(argc==4&&!strcmp(argv[1],"--lock")) return holder(argv[2],(pid_t)atoi(argv[3]));
 fprintf(stderr,"jmake-runner: invalid invocation\n"); return 64;
}
