/**
 * \file cm_dcp.h
 *
 * \brief Data compress algorithm.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_DCP_H
#define __CM_DCP_H

#include "stdint.h"
#include "cm_compiler.h"

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

//------------------------------------------------------------------------------
// Bits define
//------------------------------------------------------------------------------
cm_static_inline uint8_t cm_dcp_bits_valid(uint32_t data)
{
    int bits_valid = 0;
    while (data) {
        data >>= 1;
        bits_valid++;
    }
    return bits_valid;
}

/* Codec contracts:
 * - Empty input returns zero and performs no buffer access; nonempty input
 *   requires valid pointers and nonzero output capacity.
 * - Byte decoders reject truncated, over-width, and capacity-exceeding input.
 *   On error they return -1; a previously completed prefix may already be stored,
 *   but an incomplete value is never written and capacity is never exceeded.
 * - Delta transforms use modulo-2^16/2^32 differences, including full-width
 *   extreme jumps. count==0 is a no-op.
 * - Compression transforms p_data in place. A later insufficient-output error
 *   does not restore the original input; input/output storage must not overlap.
 */

//------------------------------------------------------------------------------
// Zigzag translate
//------------------------------------------------------------------------------

cm_static_inline uint16_t cm_dcp16_int2zig(int16_t data)
{
    return (uint16_t)(((uint32_t)(uint16_t)data << 1) ^
                      (UINT32_C(0) - (uint32_t)(data < 0)));
}
cm_static_inline int16_t cm_dcp16_zig2int(uint16_t data)
{
    return (data & 1) ? -1 - (int32_t)(data >> 1) : (int32_t)(data >> 1);
}
cm_static_inline uint32_t cm_dcp32_int2zig(int32_t data)
{
    return ((uint32_t)data << 1) ^ (UINT32_C(0) - (uint32_t)(data < 0));
}
cm_static_inline int32_t cm_dcp32_zig2int(uint32_t data)
{
    return (data & 1) ? -1 - (int32_t)(data >> 1) : (int32_t)(data >> 1);
}

//------------------------------------------------------------------------------
// Data small translate
//------------------------------------------------------------------------------

/**
 * \brief Small the data by next subtract previous
 * \param[in] p_data : Pointer to data
 * \param[in] count  : Data count
 * \return None
 */
void cm_dcp16_small_sub(int16_t* p_data, uint32_t count);

/**
 * \brief Recover the data by previous add error
 * \param[in] p_data : Pointer to data
 * \param[in] count  : Data count
 * \return None
 */
void cm_dcp16_small_add(int16_t* p_data, uint32_t count);

/**
 * \brief Small the data by next subtract previous
 * \param[in] p_data : Pointer to data
 * \param[in] count  : Data count
 * \return None
 */
void cm_dcp32_small_sub(int32_t* p_data, uint32_t count);

/**
 * \brief Recover the data by previous add error
 * \param[in] p_data : Pointer to data
 * \param[in] count  : Data count
 * \return None
 */
void cm_dcp32_small_add(int32_t* p_data, uint32_t count);

//------------------------------------------------------------------------------
// Encode 8bit
//------------------------------------------------------------------------------
/**
 * \brief Encode data to 8 bit value
 * \param[in] p_data : Pointer to the data
 * \param[in] count  : Data count
 * \param[in] p_buf  : Pointer to out buffer
 * \param[in] size   : Buffer size
 * \return Data size in buffer
 */
int cm_dcp16_8bit_encode(uint16_t* p_data,
                         uint32_t  count,
                         uint8_t*  p_buf,
                         uint32_t  size);

/**
 * \brief Decode data 8 bit value to data
 * \param[in] p_buf  : Pointer to input buffer
 * \param[in] size   : Buffer data size
 * \param[in] p_data : Pointer to the data buffer
 * \param[in] count  : Data buffer size
 * \return Data count in buffer
 */
int cm_dcp16_8bit_decode(uint8_t*  p_buf,
                         uint32_t  size,
                         uint16_t* p_data,
                         uint32_t  count);

/**
 * \brief Encode data to 8 bit value
 * \param[in] p_data : Pointer to the data
 * \param[in] count  : Data count
 * \param[in] p_buf  : Pointer to out buffer
 * \param[in] size   : Buffer size
 * \return Data size in buffer
 */
int cm_dcp32_8bit_encode(uint32_t* p_data,
                         uint32_t  count,
                         uint8_t*  p_buf,
                         uint32_t  size);

/**
 * \brief Decode data 8 bit value to data
 * \param[in] p_buf  : Pointer to input buffer
 * \param[in] size   : Buffer data size
 * \param[in] p_data : Pointer to the data buffer
 * \param[in] count  : Data buffer size
 * \return Data count in buffer
 */
int cm_dcp32_8bit_decode(uint8_t*  p_buf,
                         uint32_t  size,
                         uint32_t* p_data,
                         uint32_t  count);

//------------------------------------------------------------------------------
// Interface
//------------------------------------------------------------------------------

/**
 * \brief Compress data to buffer
 * \param[in] p_data : Pointer to array data
 * \param[in] count  : Array count
 * \param[out] p_buf : Pointer to output buffer
 * \param[in] size   : Buffer size
 * \return Encoded byte count, zero for empty input, or -1 on error.
 */
int cm_dcp16_compress(int16_t* p_data,
                      uint32_t count,
                      uint8_t* p_buf,
                      uint32_t size);

/**
 * \brief Decompress buffer to data
 * \param[in] p_buf  : Pointer to buffer
 * \param[in] size   : Buffer size
 * \param[out] p_data: Pointer to array data
 * \param[in] count  : Array count
 * \return Decoded element count, zero for empty input, or -1 on error.
 */
int cm_dcp16_decompress(uint8_t* p_buf,
                        uint32_t size,
                        int16_t* p_data,
                        uint32_t count);

/**
 * \brief Compress data to buffer
 * \param[in] p_data : Pointer to array data
 * \param[in] count  : Array count
 * \param[out] p_buf : Pointer to output buffer
 * \param[in] size   : Buffer size
 * \return Encoded byte count, zero for empty input, or -1 on error.
 */
int cm_dcp32_compress(int32_t* p_data,
                      uint32_t count,
                      uint8_t* p_buf,
                      uint32_t size);

/**
 * \brief Decompress buffer to data
 * \param[in] p_buf  : Pointer to buffer
 * \param[in] size   : Buffer size
 * \param[out] p_data: Pointer to array data
 * \param[in] count  : Array count
 * \return Decoded element count, zero for empty input, or -1 on error.
 */
int cm_dcp32_decompress(uint8_t* p_buf,
                        uint32_t size,
                        int32_t* p_data,
                        uint32_t count);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif // __CM_DCP_H
