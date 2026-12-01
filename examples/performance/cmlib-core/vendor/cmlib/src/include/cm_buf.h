/**
 * \file cm_buf.h
 *
 * \brief Buffer data interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_BUF_H_
#define __CM_BUF_H_

#include "stdint.h"

/** \brief Buffer define */
typedef struct cm_buf {
    uint8_t* p_start;
    uint32_t has;
    uint32_t size;
} cm_buf_t;

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Initialize the buffer
 * \param[in] p_dev : Pointer to the buffer struct memory
 * \param[in] p_buf : Pointer to the data buffer memory
 * \param[in] size  : Data buffer size
 * \return 0 Initialize OK
 */
int cm_buf_init(cm_buf_t* p_dev, void* p_buf, uint32_t size);

/**
 * \brief Tell the buffer the size has be used
 * \param[in] p_dev : Pointer to the buffer struct memory
 * \param[in] size  : how much size has be used
 * \return 0 OK
 */
int cm_buf_add_used(cm_buf_t* p_dev, uint32_t size);

/**
 * \brief Is buffer full
 * \param[in] p_dev : Pointer to the buffer struct memory
 * \return 1 if buffer is full
 */
uint8_t cm_buf_full(cm_buf_t* p_dev);

/**
 * \brief Get the current buffer pointer
 * \param[in] p_dev : Pointer to the buffer struct memory
 * \return !NULL Current buffer pointer can be save data
 */
void* cm_buf_cur(cm_buf_t* p_dev);

/**
 * \brief Get the remain buffer size
 * \param[in] p_dev : Pointer to the buffer struct memory
 * \return Remain buffer size
 */
uint32_t cm_buf_remain(cm_buf_t* p_dev);

/**
 * \brief Malloc buffer from memory
 * \param[in] p_dev : Pointer to the buffer struct memory
 * \param[in] size  : Size need
 * \param[in] align : Address align
 * \return !NULL Buffer malloc from memory
 */
void* cm_buf_malloc_align(cm_buf_t* p_dev, uint32_t size, uint8_t align);

/**
 * \brief Malloc buffer from memory
 * \param[in] p_dev : Pointer to the buffer struct memory
 * \param[in] size  : Size need
 * \return !NULL Buffer malloc from memory
 */
void* cm_buf_malloc(cm_buf_t* p_dev, uint32_t size);

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_BUF_H_
