/**
 * \file cm_cpu.h
 *
 * \brief CPU interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_CPU_H_
#define __CM_CPU_H_

#include "stdint.h"

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Get the CPU ID
 * \param[out] p_length : if !NULL, CPU id length
 * \return Pointer to the CPU ID array
 */
const uint8_t* cm_cpu_id(uint16_t* p_len);

/**
 * \brief Get the CPU time for unit millisecond
 * \return System time for unit millisecond
 */
uint32_t cm_cpu_time_ms(void);

/**
 * \brief Get the CPU time for unit microsecond
 * \return System time for unit microsecond
 */
uint32_t cm_cpu_time_us(void);

/**
 * \brief CPU delay for time for unit millisecond
 * \param[in] ms : Time delay
 * \return None
 */
void cm_cpu_mdelay(uint32_t ms);

/**
 * \brief CPU delay for time for unit millisecond
 * \param[in] us : Time delay
 * \return None
 */
void cm_cpu_udelay(uint32_t us);

/**
 * \brief CPU reset
 * \return None
 */
void cm_cpu_reset(void);

/**
 * \brief CPU soft reset with info
 * \return None
 */
void cm_cpu_reset_soft(const char* fmt, ...);

/**
 * \brief Enter the critical region
 * \return The data need to save for critical region
 */
unsigned long cm_cpu_critical_enter(void);

/**
 * \brief Exit the critical region
 * \param[in] flags : The data from Enter the critical region
 * \return None
 */
void cm_cpu_critical_exit(unsigned long flags);

/**
 * \brief Run the critical region
 * \param[in] ... : The code to run
 * \return None
 */
#define cm_cpu_critical_run(...) \
    { \
        unsigned long flags = cm_cpu_critical_enter(); \
        do { \
            __VA_ARGS__; \
        } while (0); \
        cm_cpu_critical_exit(flags); \
    }

/**
 * \brief Convert host short number to network
 * \param[in] n : host short number
 * \return Network short number
 */
uint16_t cm_cpu_htons(uint16_t n);
#ifndef CM_HTONS
#define CM_HTONS(n) cm_cpu_htons(n)
#endif

/**
 * \brief Convert network short number to host
 * \param[in] n : Network short number
 * \return host short number
 */
uint16_t cm_cpu_ntohs(uint16_t n);
#ifndef CM_NTOHS
#define CM_NTOHS(n) cm_cpu_ntohs(n)
#endif

/**
 * \brief Convert network long number to host
 * \param[in] n : host long number
 * \return Network long number
 */
uint32_t cm_cpu_htonl(uint32_t n);
#ifndef CM_HTONL
#define CM_HTONL(n) cm_cpu_htonl(n)
#endif

/**
 * \brief Convert network long number to host
 * \param[in] n : Network long number
 * \return host long number
 */
uint32_t cm_cpu_ntohl(uint32_t n);
#ifndef CM_NTOHL
#define CM_NTOHL(n) cm_cpu_ntohl(n)
#endif

/**
 * \brief Change data from local to network
 * \param[in] p_data : The data pointer
 * \param[in] size   : Data size
 * \return None
 */
void cm_cpu_htona(void* p_data, uint32_t size);
#ifndef CM_HTONA
#define CM_HTONA(p_data, size) cm_cpu_htona(p_data, size)
#endif

/**
 * \brief Change data from network to local
 * \param[in] p_data : The data pointer
 * \param[in] size   : The network data pointer
 * \return None
 */
void cm_cpu_ntoha(void* p_data, uint32_t size);
#ifndef CM_NTOHA
#define CM_NTOHA(p_data, size) cm_cpu_ntoha(p_data, size)
#endif

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_CPU_H_
