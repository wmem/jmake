#include <cautest/cautest.h>
#include <stdio.h>
extern const struct cautest_registry benchmark_registry;
static union { long double alignment; unsigned char bytes[1024*1024]; } workspace;
static int event(void *context,const struct cautest_event *value)
{
 (void)context;
 if(value->status>=CAUTEST_STATUS_FAIL)
  fprintf(stderr,"%s/%s: %s:%lu %s\n",value->suite_name?value->suite_name:"?",value->case_name?value->case_name:"?",value->file?value->file:"?",value->line,value->expression?value->expression:"");
 return 0;
}
int main(void)
{
 const struct cautest_run_config config={CAUTEST_STOP_CONTINUE};
 const struct cautest_workspace memory={workspace.bytes,sizeof(workspace.bytes)};
 const struct cautest_event_sink sink={event,NULL};struct cautest_run_result result;
 int code=cautest_run(&benchmark_registry,&config,memory,sink,&result);
 printf("{\"passed\":%lu,\"failed\":%lu,\"skipped\":%lu,\"errors\":%lu,\"instances\":%lu}\n",result.passed,result.failed,result.skipped,result.errors,result.instance_count);
 return code||result.failed||result.errors||result.skipped;
}
