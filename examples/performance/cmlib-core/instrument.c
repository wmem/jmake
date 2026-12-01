#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>
#ifndef REAL_GCC
#define REAL_GCC "/usr/bin/gcc"
#endif
#ifndef REAL_NINJA
#define REAL_NINJA "/usr/bin/ninja"
#endif
static unsigned long long now(void)
{struct timespec ts;if(clock_gettime(CLOCK_MONOTONIC,&ts))abort();return (unsigned long long)ts.tv_sec*1000000000ull+(unsigned long long)ts.tv_nsec;}
static void field(int fd,const char *text)
{size_t count=strlen(text)+1;while(count){ssize_t n=write(fd,text,count);if(n<0&&errno==EINTR)continue;if(n<=0)abort();text+=n;count-=(size_t)n;}}
static void number(int fd,unsigned long long value)
{char text[64];snprintf(text,sizeof(text),"%llu",value);field(fd,text);}
int main(int argc,char **argv)
{
 const char *base=strrchr(argv[0],'/');base=base?base+1:argv[0];int ninja=!strcmp(base,"ninja"),fd=-1;
 const char *directory=getenv("BENCH_LOG");unsigned long long begin=now();
 if(directory&&*directory){char *name=NULL;if(asprintf(&name,"%s/%s-%ld-%llu.bin",directory,ninja?"ninja":"cc",(long)getpid(),begin)<0)abort();fd=open(name,O_WRONLY|O_CREAT|O_EXCL|O_CLOEXEC,0600);free(name);if(fd<0){perror("benchmark log");return 121;}field(fd,ninja?"ninja":"cc");number(fd,begin);number(fd,(unsigned long long)getpid());number(fd,(unsigned long long)argc);for(int i=0;i<argc;i++)field(fd,argv[i]);}
 const char *program=ninja?REAL_NINJA:REAL_GCC;argv[0]=(char*)program;
 if(!ninja){if(fd>=0)close(fd);unsetenv("BENCH_LOG");execv(program,argv);perror("benchmark gcc exec");return 122;}
 pid_t child=fork();if(child<0){perror("benchmark fork");return 123;}if(!child){execv(program,argv);perror("benchmark ninja exec");_exit(124);}
 int status;while(waitpid(child,&status,0)<0){if(errno!=EINTR){perror("benchmark wait");return 125;}}
 int code=WIFEXITED(status)?WEXITSTATUS(status):128+WTERMSIG(status);if(fd>=0){number(fd,now());number(fd,(unsigned long long)code);close(fd);}return code;
}
