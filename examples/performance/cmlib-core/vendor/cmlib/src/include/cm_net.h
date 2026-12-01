/**
 * \file cm_net.h
 *
 * \brief Network interface.
 *
 * \internal
 * \par Modification history
 * - 1.00 2024-01-24 MeM : first create the file
 * \endinternal
 */

#ifndef __CM_NET_H_
#define __CM_NET_H_

#include "cm_compiler.h"
#include "cm_netdev.h"

#if defined(__cplusplus)
extern "C" {
#endif //__cplusplus

/**
 * \brief Create socket
 * \param[in] protocol : net protocol
 * \return Socket Pointer for net, if NULL, create failed.
 */
cm_static_inline void* cm_net_create(cm_net_protl_t protocol)
{
    return cm_netdev_create(gp_netdev_default, protocol);
}

/**
 * \brief Create socket and bind socket local port
 * \param[in] protocol : Net protocol
 * \param[in] port     : Port need to bind
 * \retval  Socket Pointer for net, if NULL, create failed.
 */
cm_static_inline void* cm_net_create_and_bind(cm_net_protl_t protl,
                                              uint16_t       port)
{
    return cm_netdev_create_and_bind(gp_netdev_default, protl, port);
}

/**
 * \brief Delete socket
 * \param[in] socket : Socket create from cm_net_create
 * \retval  0 Delete OK
 */
cm_static_inline int cm_net_delete(void* socket)
{
    return cm_netdev_delete(gp_netdev_default, socket);
}

/**
 * \brief Connect server
 * \param[in] socket : socket
 * \param[in] host   : The host string
 * \param[in] port   : Host port
 * \param[in] tmout  : The time out for unit millisecond
 * \retval   0 Connect OK
 * \retval < 0 Connect Failed
 */
cm_static_inline int
cm_net_connect(void* socket, const char* host, uint16_t port, uint32_t tmout)
{
    return cm_netdev_connect(gp_netdev_default, socket, host, port, tmout);
}

/**
 * \brief Send data to peer
 * \param[in] socket : socket
 * \param[in] p_data : Pointer to data buffer
 * \param[in] size   : Data size
 * \param[in] tmout  : The time out for unit millisecond
 * \retval >= 0 Send OK
 * \retval <  0 Send Failed
 */
cm_static_inline int
cm_net_send(void* socket, const void* p_data, uint32_t size, uint32_t tmout)
{
    return cm_netdev_send(gp_netdev_default, socket, p_data, size, tmout);
}

/**
 * \brief Send data to peer
 * \param[in] socket : socket
 * \param[in] p_data : Pointer to data buffer
 * \param[in] size   : Data size
 * \param[in] host   : The host string
 * \param[in] port   : Host port
 * \param[in] tmout  : The time out for unit millisecond
 * \retval >= 0 Send OK
 * \retval <  0 Send Failed
 */
cm_static_inline int cm_net_sendto(void*       socket,
                                   const void* p_data,
                                   uint32_t    size,
                                   const char* host,
                                   uint16_t    port,
                                   uint32_t    tmout)
{
    return cm_netdev_sendto(gp_netdev_default,
                            socket,
                            p_data,
                            size,
                            host,
                            port,
                            tmout);
}

/**
 * \brief Receive data
 * \param[in] socket : socket
 * \param[in] p_buf  : Buffer for data storage
 * \param[in] size   : Buffer size
 * \param[in] tmout  : The time out for unit millisecond
 * \retval >= 0 Receive data size
 * \retval <  0 Receive error
 */
cm_static_inline int
cm_net_recv(void* socket, void* p_buf, uint32_t size, uint32_t tmout)
{
    return cm_netdev_recv(gp_netdev_default, socket, p_buf, size, tmout);
}

/**
 * \brief Receive data and get the remote info
 * \param[in] socket      : socket
 * \param[in] p_buf       : Buffer for data storage
 * \param[in] size        : Buffer size
 * \param[in] p_remote    : Remote address
 * \param[in] remote_size : Buffer to remote size
 * \param[in] p_port      : Remote port
 * \param[in] tmout       : The time out for unit millisecond
 * \retval >= 0 Receive data size
 * \retval <  0 Receive error
 */
cm_static_inline int cm_net_recvfrom(void*     socket,
                                     void*     p_buf,
                                     uint32_t  size,
                                     char*     p_remote,
                                     uint8_t   remote_size,
                                     uint16_t* p_port,
                                     uint32_t  tmout)
{
    return cm_netdev_recvfrom(gp_netdev_default,
                              socket,
                              p_buf,
                              size,
                              p_remote,
                              remote_size,
                              p_port,
                              tmout);
}

#if defined(__cplusplus)
}
#endif //__cplusplus

#endif //__CM_NET_H_
