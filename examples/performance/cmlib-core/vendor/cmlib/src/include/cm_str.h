/**
 * \file cm_str.h
 *
 * \brief String interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_STR_H_
#define __CM_STR_H_

#include "stdint.h"

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Convert string hex to buffer
 * \param[in] hex  : Hex string
 * \param[in] p_buf: Pointer to buffer
 * \param[in] size : Buffer size
 * \retval <0 Convert failed
 * \retval >0 size of convert OK
 */
int cm_str_hex2byte(const char* hex, uint8_t* p_buf, uint32_t size);

/**
 * \brief Convert byte array to hex string
 * \param[in] p_data : Pointer to data array
 * \param[in] size   : Data size
 * \param[in] p_buf  : String buffer
 * \return None
 */
void cm_str_byte2hex(const uint8_t* p_data, uint32_t size, char* p_buf);

/**
 * \brief Check this is hex string
 * \param[in] p_data : Pointer to string
 * \retval 1 : All data is hex string value
 * \retval 0 : Data Contain char is not hex string value
 */
uint8_t cm_str_hex_string_check(const char* data);

/**
 * \brief Trimmed the string empty char
 * \param[in] p_buf : pointer to buffer store string
 * \return first char not space char
 */
char* cm_str_trimmed(char* p_buf);

/**
 * \brief convert string line to argument count and argument value
 * \param[in] str  : pointer to buffer store string
 * \param[in] argc : Argument count max
 * \param[out] argv : Storage for at most argc token pointers
 * \return Total token count (may exceed argc), or -1 for invalid arguments.
 * \note Modifies str in place. argc=0 with argv=NULL counts without storing.
 *       Only the first min(return value, argc) pointers are written.
 */
int cm_str_argument(char* str, int argc, char** argv);

/**
 * \brief Print memory data
 * \param[in] p_data    : Pointer to data
 * \param[in] size      : Data size
 * \param[in] pfn_print : Print function
 */
void cm_str_print_memory(const void* p_data,
                         uint32_t    size,
                         int         (*pfn_print)(const char* format, ...));

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_STR_H_
