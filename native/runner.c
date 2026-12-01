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
/* GCC depfiles must at least contain a nonempty target and rule separator.
 * Ninja performs its complete dependency parser before releasing consumers. */
static int depfile_header(const char *path) {
 FILE *f=fopen(path,"rb");if(!f) return 0;
 int c,escaped=0,target=0,valid=0;
 while((c=fgetc(f))!=EOF) {
  if(escaped) {if(c!='\n'&&c!='\r') target=1;escaped=0;continue;}
  if(c=='\\') {escaped=1;continue;}
  if(c==':') {valid=target;break;}
  if(c=='\n'||c=='\r'||c=='#') break;
  if(c!=' '&&c!='\t') target=1;
 }
 if(ferror(f)) valid=0;
 fclose(f);return valid;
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
 /* pending contains the exact old output group and survives every error. */
 if(link(spec,pending)) {perror("register pending (recover first)"); return 65;}
 if(unlink(confirmed) && errno!=ENOENT) die("unconfirm");
 pid_t child=fork(); if(child<0) die("fork");
 if(!child) {prctl(PR_SET_PDEATHSIG,SIGKILL); if(getppid()==1) _exit(130);
  if(chdir(cwd)) die(cwd);
  for(int i=0;i<envn;i++) {char *eq=strchr(env[i],'='); if(!eq) _exit(64); *eq=0; if(setenv(env[i],eq+1,1)) die("setenv");}
  execvp(argv[0],argv); perror(argv[0]); _exit(127); }
 int status; while(waitpid(child,&status,0)<0) if(errno!=EINTR) die("wait");
 int code=waitcode(status); if(code) return code;
 for(int i=0;i<n;i++) if(!safe_parent(outputs[i]) || !regular(outputs[i])) {fprintf(stderr,"missing regular output: %s\n",outputs[i]); return 65;}
 if(*depfile && (!safe_parent(depfile)||!regular(depfile)||!depfile_header(depfile))) {fprintf(stderr,"missing or invalid GCC depfile: %s\n",depfile); return 65;}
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
