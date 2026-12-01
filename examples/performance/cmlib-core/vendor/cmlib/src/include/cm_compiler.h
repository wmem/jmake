/**
 * \file cm_compiler.h
 *
 * \brief Compiler define
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_COMPILER_H_
#define __CM_COMPILER_H_

#ifdef __CC_ARM // ARM Compiler
#define CM_SECTION(x)    __attribute__((section(x)))
#define CM_USED          __attribute__((used))
#define CM_ALIGN(n)      __attribute__((aligned(n)))
#define CM_WEAK          __weak
#define CM_PACK          __packed
#define cm_static_inline static __inline
#define CM_NOP           __nop

#elif defined(__IAR_SYSTEMS_ICC__) // for IAR Compiler
#define CM_SECTION(x) @x
#define CM_USED
#define PRAGMA(x)        _Pragma(#x)
#define CM_ALIGN(n)      PRAGMA(data_alignment = n)
#define CM_WEAK          __weak
#define cm_static_inline static inline

#elif defined(__GNUC__) // GNU GCC Compiler
#define CM_SECTION(x)    __attribute__((section(x)))
#define CM_USED          __attribute__((used))
#define CM_ALIGN(n)      __attribute__((aligned(n)))
#define CM_WEAK          __attribute__((weak))
#define CM_PACK          __attribute__((packed))
#define cm_static_inline static __inline

#else
#define CM_SECTION(x)
#define CM_USED
#define CM_ALIGN(n)
#define CM_WEAK
#define CM_PACK
#define cm_static_inline
#error not supported tool chain
#endif

#endif //__CM_COMPILER_H_
