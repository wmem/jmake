/**
 * \file cm_sh.h
 *
 * \brief CMSH interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_SH_H_
#define __CM_SH_H_

#include "cm_export.h"

#ifdef CMSH_UNUSED
#ifndef CMSH_CALL_UNUSED
#define CMSH_CALL_UNUSED
#endif // CMSH_CALL_UNUSED
#endif // CMSH_UNUSED

/** \brief Call interface */
typedef int (*cmsh_call_cb_t)(void);

/** \brief Call command */
typedef struct cmsh_call {
    const char*    name;
    cmsh_call_cb_t func;
    const char*    desc;
    const char*    help;
} cmsh_call_t;

#define CMSH_CALL_EXPORT_VAR(call, cmd, desc, help) \
    const CM_EXPORT_VAR(cmsh_call_t, cmsh_call_##cmd, cmsh_call) = { \
        #cmd, \
        (cmsh_call_cb_t)(void*)call, \
        #desc, \
        help, \
    };

#ifdef CMSH_CALL_UNUSED
#define CMSH_CALL_EXPORT(call, desc)              cm_unused_function(call)
#define CMSH_CALL_EXPORT_HELP(call, desc, help)   cm_unused_function(call)
#define CMSH_CALL_EXPORT_ALIAS(call, alias, desc) cm_unused_function(call)
#define CMSH_CALL_EXPORT_ALIAS_HELP(call, alias, desc, help) \
    cm_unused_function(call)
#else
#define CMSH_CALL_EXPORT(call, desc) \
    CMSH_CALL_EXPORT_VAR(call, call, desc, "\tNo help info")
#define CMSH_CALL_EXPORT_HELP(call, desc, help) \
    CMSH_CALL_EXPORT_VAR(call, call, desc, help)
#define CMSH_CALL_EXPORT_ALIAS(call, alias, desc) \
    CMSH_CALL_EXPORT_VAR(call, alias, desc, "\tNo help info")
#define CMSH_CALL_EXPORT_ALIAS_HELP(call, alias, desc, help) \
    CMSH_CALL_EXPORT_VAR(call, alias, desc, help)
#endif

/** \brief Call interface */
typedef void (*cmsh_argv_cb_t)(void);

/** \brief Call command */
typedef struct cmsh_argv {
    const char*    name;
    cmsh_argv_cb_t func;
    const char*    desc;
    const char*    help;
} cmsh_argv_t;

/** \brief Argument count */
extern uint16_t g_cmsh_argc;

/** \brief Argument value array */
extern char** g_cmsh_argv;

#define CMSH_ARGV_EXPORT_VAR(call, cmd, desc, help) \
    const CM_EXPORT_VAR(cmsh_argv_t, cmsh_argv_##cmd, cmsh_argv) = { \
        #cmd, \
        call, \
        #desc, \
        help, \
    };

#ifdef CMSH_UNUSED
#define CMSH_ARGV_EXPORT(call, desc)              cm_unused_function(call)
#define CMSH_ARGV_EXPORT_HELP(call, desc, help)   cm_unused_function(call)
#define CMSH_ARGV_EXPORT_ALIAS(call, alias, desc) cm_unused_function(call)
#define CMSH_ARGV_EXPORT_ALIAS_HELP(call, alias, desc, help) \
    cm_unused_function(call)
#else
#define CMSH_ARGV_EXPORT(call, desc) \
    CMSH_ARGV_EXPORT_VAR(call, call, desc, "\tNo help info")
#define CMSH_ARGV_EXPORT_HELP(call, desc, help) \
    CMSH_ARGV_EXPORT_VAR(call, call, desc, help)
#define CMSH_ARGV_EXPORT_ALIAS(call, alias, desc) \
    CMSH_ARGV_EXPORT_VAR(call, alias, desc, "\tNo help info")
#define CMSH_ARGV_EXPORT_ALIAS_HELP(call, alias, desc, help) \
    CMSH_ARGV_EXPORT_VAR(call, alias, desc, help)
#endif

/** \brief Print interface */
typedef int (*cmsh_print_t)(const char* format, ...);

/** \brief Get char interface  */
typedef int (*cmsh_getchar_t)(void);

/** \brief Read data interface */
typedef int (*cmsh_read_t)(uint8_t* p_buf, uint16_t size);

/** \brief Write data interface */
typedef void (*cmsh_write_t)(const void* p_buf, uint16_t size);

/** \brief cmsh device interface */
typedef struct cmsh_dev_ops {
    cmsh_getchar_t pfn_getchar;
    cmsh_read_t    pfn_read;
    cmsh_write_t   pfn_write;
    cmsh_print_t   pfn_print;
} cmsh_dev_ops_t;

/** \brief Global interface */
extern const cmsh_dev_ops_t* gp_cmsh_ops;

/** \brief Global print interface */
extern cmsh_print_t gfn_cmsh_print;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/** \brief Handle line data */
void cmsh_handle_line(char* data, const cmsh_dev_ops_t* p_ops);

/** \brief Auto complete */
void cmsh_auto_complete(char* prefix, uint16_t max, cmsh_print_t pfn_print);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_SH_H
